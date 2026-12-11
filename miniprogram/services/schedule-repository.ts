import type {
  CycleRule,
  DateKey,
  DayEntry,
  DecodedShareSchedule,
  PartnerProfile,
  ScheduleDatabase,
  ShiftType,
  UserSettings,
} from '../models/types';
import { createDefaultShifts, PARTNER_EMOJIS } from './palette';
import { calculateShiftHours } from './schedule-engine';
import { LocalStorageAdapter } from './storage-adapter';
import type { IStorageAdapter } from './storage-adapter';

const STORAGE_KEY = 'shift_calendar_db_v1';
const DB_VERSION = 1;

function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createInitialDatabase(): ScheduleDatabase {
  return {
    version: DB_VERSION,
    shifts: createDefaultShifts(),
    cycleRules: [],
    dayEntries: {},
    partners: [],
    settings: {
      userName: '我',
      weekStartsOn: 1,
      showLunarInCell: true,
      showHolidayTag: true,
      themeMode: 'auto',
      cloudSyncEnabled: false,
      cloudEnvId: '',
      cloudShareCode: '',
    },
    updatedAt: Date.now(),
  };
}

export class ScheduleRepository {
  private adapter: IStorageAdapter;
  private cache: ScheduleDatabase | null = null;
  private onAfterSave: ((db: ScheduleDatabase) => void) | null = null;

  constructor(adapter: IStorageAdapter) {
    this.adapter = adapter;
  }

  setAfterSaveListener(listener: ((db: ScheduleDatabase) => void) | null): void {
    this.onAfterSave = listener;
  }

  getDriverName(): string {
    const settings = this.getSettings();
    if (settings.cloudSyncEnabled && settings.cloudEnvId) {
      return 'cloudbase';
    }
    return this.adapter.driverName;
  }

  private mergePartnerShifts(userShifts: ShiftType[], partner: PartnerProfile | null): ShiftType[] {
    const sorted = [...userShifts].sort((a, b) => a.sortOrder - b.sortOrder);
    const result: ShiftType[] = sorted.map((s) => ({ ...s }));
    const existingIds = new Set(result.map((s) => s.id));

    if (!result.some((s) => s.isRest)) {
      const fallbackRest = createDefaultShifts().find((s) => s.isRest);
      if (fallbackRest && !existingIds.has(fallbackRest.id)) {
        result.push({ ...fallbackRest, sortOrder: result.length });
        existingIds.add(fallbackRest.id);
      }
    }

    if (partner && Array.isArray(partner.shifts)) {
      const referencedIds = new Set<string>();
      for (const rule of partner.cycleRules || []) {
        for (const sid of rule.pattern || []) {
          if (sid) referencedIds.add(sid);
        }
      }
      for (const sid of Object.values(partner.overrides || {})) {
        if (sid) referencedIds.add(sid);
      }

      for (const ps of partner.shifts) {
        if (!existingIds.has(ps.id) && (partner.source === 'shared' || referencedIds.has(ps.id))) {
          result.push({ ...ps });
          existingIds.add(ps.id);
        }
      }
    }

    return result;
  }

  private syncManualPartnersShifts(db: ScheduleDatabase): void {
    if (!Array.isArray(db.partners) || db.partners.length === 0) return;
    db.partners = db.partners.map((partner) => {
      if (partner.source !== 'manual') return partner;
      return {
        ...partner,
        shifts: this.mergePartnerShifts(db.shifts, partner),
      };
    });
  }

  bootstrap(): ScheduleDatabase {
    const existing = this.adapter.get<ScheduleDatabase>(STORAGE_KEY);
    if (existing && Array.isArray(existing.shifts) && existing.shifts.length > 0) {
      // 向前兼容字段补齐
      const initial = createInitialDatabase();
      this.cache = {
        ...initial,
        ...existing,
        settings: {
          ...initial.settings,
          ...(existing.settings || {}),
        },
        dayEntries: existing.dayEntries || {},
        cycleRules: existing.cycleRules || [],
        partners: existing.partners || [],
      };
      this.syncManualPartnersShifts(this.cache);
      return this.cache;
    }

    const fresh = createInitialDatabase();
    this.save(fresh, false);
    return fresh;
  }

  getDatabase(): ScheduleDatabase {
    if (!this.cache) {
      return this.bootstrap();
    }
    return this.cache;
  }

  /**
   * 应用来自微信云开发的最新快照（不重新触发自动上传，保留当前设备的云开关与环境ID）
   */
  applyCloudSnapshot(remote: ScheduleDatabase): void {
    if (!remote || !Array.isArray(remote.shifts) || remote.shifts.length === 0) return;
    const localSettings = this.getSettings();
    const initial = createInitialDatabase();
    const merged: ScheduleDatabase = {
      ...initial,
      ...remote,
      settings: {
        ...initial.settings,
        ...(remote.settings || {}),
        cloudSyncEnabled: localSettings.cloudSyncEnabled,
        cloudEnvId: localSettings.cloudEnvId || (remote.settings && remote.settings.cloudEnvId) || '',
      },
      dayEntries: remote.dayEntries || {},
      cycleRules: remote.cycleRules || [],
      partners: remote.partners || [],
      updatedAt: remote.updatedAt || Date.now(),
    };
    this.syncManualPartnersShifts(merged);
    this.cache = merged;
    this.adapter.set(STORAGE_KEY, merged);
  }

  private save(db: ScheduleDatabase, notifyCloud = true): void {
    db.updatedAt = Date.now();
    this.cache = db;
    this.adapter.set(STORAGE_KEY, db);
    if (notifyCloud && this.onAfterSave) {
      this.onAfterSave(db);
    }
  }

  /* ==================== 班次管理 ==================== */

  getShifts(): ShiftType[] {
    return [...this.getDatabase().shifts].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  getPartnerEditableShifts(partner: PartnerProfile | null): ShiftType[] {
    return this.mergePartnerShifts(this.getShifts(), partner);
  }

  upsertShift(input: Omit<ShiftType, 'id' | 'sortOrder' | 'workHours'> & { id?: string; workHours?: number }): ShiftType {
    const db = this.getDatabase();
    const computedHours = input.workHours !== undefined
      ? input.workHours
      : calculateShiftHours(input.startTime, input.endTime, input.isRest);

    if (input.id) {
      const idx = db.shifts.findIndex((s) => s.id === input.id);
      if (idx >= 0) {
        const updated: ShiftType = {
          ...db.shifts[idx],
          name: input.name.trim(),
          shortName: (input.shortName || input.name).trim().slice(0, 2),
          colorId: input.colorId,
          startTime: input.isRest ? '' : input.startTime,
          endTime: input.isRest ? '' : input.endTime,
          workHours: input.isRest ? 0 : computedHours,
          isRest: input.isRest,
        };
        db.shifts[idx] = updated;
        this.syncManualPartnersShifts(db);
        this.save(db);
        return updated;
      }
    }

    const created: ShiftType = {
      id: generateId('shift'),
      name: input.name.trim(),
      shortName: (input.shortName || input.name).trim().slice(0, 2),
      colorId: input.colorId,
      startTime: input.isRest ? '' : input.startTime,
      endTime: input.isRest ? '' : input.endTime,
      workHours: input.isRest ? 0 : computedHours,
      isRest: input.isRest,
      sortOrder: db.shifts.length,
    };
    db.shifts.push(created);
    this.syncManualPartnersShifts(db);
    this.save(db);
    return created;
  }

  deleteShift(shiftId: string): boolean {
    const db = this.getDatabase();
    if (db.shifts.length <= 1) return false;
    db.shifts = db.shifts.filter((s) => s.id !== shiftId);
    // 清理引用该班次的单日覆盖与周期项
    for (const dateKey of Object.keys(db.dayEntries)) {
      if (db.dayEntries[dateKey].shiftId === shiftId) {
        db.dayEntries[dateKey].shiftId = undefined;
      }
    }
    db.cycleRules = db.cycleRules.map((rule) => ({
      ...rule,
      pattern: rule.pattern.map((id) => (id === shiftId ? '' : id)),
    }));
    this.syncManualPartnersShifts(db);
    this.save(db);
    return true;
  }

  /* ==================== 单日排班与备注 ==================== */

  setDayShift(date: DateKey, shiftId: string | null): void {
    const db = this.getDatabase();
    const prev = db.dayEntries[date] || { date, updatedAt: Date.now() };
    db.dayEntries[date] = {
      ...prev,
      date,
      shiftId,
      updatedAt: Date.now(),
    };
    this.save(db);
  }

  setDayNote(date: DateKey, note: string): void {
    const db = this.getDatabase();
    const trimmed = note.trim();
    const prev = db.dayEntries[date];
    if (!prev && !trimmed) return;

    const next: DayEntry = {
      ...(prev || { date }),
      date,
      note: trimmed,
      updatedAt: Date.now(),
    };

    if (!next.note && next.shiftId === undefined) {
      delete db.dayEntries[date];
    } else {
      db.dayEntries[date] = next;
    }
    this.save(db);
  }

  /* ==================== 周期规则管理 ==================== */

  getCycleRules(): CycleRule[] {
    return [...this.getDatabase().cycleRules].sort((a, b) => b.createdAt - a.createdAt);
  }

  addCycleRule(
    input: { name: string; startDate: DateKey; endDate: DateKey; pattern: string[] },
    clearOverridesInRange = true
  ): CycleRule {
    const db = this.getDatabase();
    const rule: CycleRule = {
      id: generateId('cycle'),
      name: input.name.trim() || '自定义周期',
      startDate: input.startDate,
      endDate: input.endDate,
      pattern: input.pattern,
      createdAt: Date.now(),
    };
    db.cycleRules.push(rule);

    // 若用户选择覆盖区间内的旧单日班次，仅清除 shiftId，保留单日备注
    if (clearOverridesInRange) {
      for (const dateKey of Object.keys(db.dayEntries)) {
        if (dateKey >= rule.startDate && (!rule.endDate || dateKey <= rule.endDate)) {
          const entry = db.dayEntries[dateKey];
          if (entry && entry.shiftId !== undefined) {
            entry.shiftId = undefined;
            if (!entry.note) {
              delete db.dayEntries[dateKey];
            }
          }
        }
      }
    }

    this.save(db);
    return rule;
  }

  deleteCycleRule(ruleId: string): void {
    const db = this.getDatabase();
    db.cycleRules = db.cycleRules.filter((r) => r.id !== ruleId);
    this.save(db);
  }

  /* ==================== 亲友班表管理 ==================== */

  getPartners(): PartnerProfile[] {
    return [...this.getDatabase().partners].sort((a, b) => b.updatedAt - a.updatedAt);
  }

  upsertPartner(partner: Omit<PartnerProfile, 'id' | 'updatedAt'> & { id?: string }): PartnerProfile {
    const db = this.getDatabase();
    if (partner.id) {
      const idx = db.partners.findIndex((p) => p.id === partner.id);
      if (idx >= 0) {
        const updated: PartnerProfile = {
          ...db.partners[idx],
          ...partner,
          id: partner.id,
          updatedAt: Date.now(),
        };
        db.partners[idx] = updated;
        this.save(db);
        return updated;
      }
    }

    const created: PartnerProfile = {
      ...partner,
      id: generateId('partner'),
      avatarEmoji: partner.avatarEmoji || PARTNER_EMOJIS[db.partners.length % PARTNER_EMOJIS.length],
      updatedAt: Date.now(),
    };
    db.partners.push(created);
    this.save(db);
    return created;
  }

  importPartnerFromShare(decoded: DecodedShareSchedule, customName?: string): PartnerProfile {
    const db = this.getDatabase();
    const name = (customName || decoded.ownerName || '亲友').trim();
    const existing = db.partners.find((p) => p.name === name && p.source === 'shared');

    if (existing) {
      // 合并新导入月份的班次快照，保留其他月份记录
      const mergedOverrides = { ...existing.overrides, ...decoded.overrides };
      return this.upsertPartner({
        ...existing,
        shifts: decoded.shifts,
        cycleRules: decoded.cycleRules.length > 0 ? decoded.cycleRules : existing.cycleRules,
        overrides: mergedOverrides,
      });
    }

    return this.upsertPartner({
      name,
      avatarEmoji: PARTNER_EMOJIS[db.partners.length % PARTNER_EMOJIS.length],
      colorId: 'sakura',
      shifts: decoded.shifts,
      cycleRules: decoded.cycleRules,
      overrides: decoded.overrides,
      source: 'shared',
    });
  }

  deletePartner(partnerId: string): void {
    const db = this.getDatabase();
    db.partners = db.partners.filter((p) => p.id !== partnerId);
    this.save(db);
  }

  /* ==================== 偏好设置与备份 ==================== */

  getSettings(): UserSettings {
    return { ...this.getDatabase().settings };
  }

  updateSettings(patch: Partial<UserSettings>): UserSettings {
    const db = this.getDatabase();
    db.settings = {
      ...db.settings,
      ...patch,
    };
    this.save(db);
    return { ...db.settings };
  }

  exportBackupJson(): string {
    return JSON.stringify(this.getDatabase());
  }

  importBackupJson(raw: string): boolean {
    try {
      const parsed = JSON.parse(raw) as ScheduleDatabase;
      if (!parsed || !Array.isArray(parsed.shifts) || parsed.shifts.length === 0) {
        return false;
      }
      const initial = createInitialDatabase();
      const normalized: ScheduleDatabase = {
        ...initial,
        ...parsed,
        version: DB_VERSION,
        settings: {
          ...initial.settings,
          ...(parsed.settings || {}),
        },
        dayEntries: parsed.dayEntries || {},
        cycleRules: parsed.cycleRules || [],
        partners: parsed.partners || [],
      };
      this.save(normalized);
      return true;
    } catch {
      return false;
    }
  }

  resetAll(): void {
    const fresh = createInitialDatabase();
    this.save(fresh);
  }
}

let singletonRepo: ScheduleRepository | null = null;

export function getScheduleRepository(): ScheduleRepository {
  if (!singletonRepo) {
    singletonRepo = new ScheduleRepository(new LocalStorageAdapter());
  }
  return singletonRepo;
}
