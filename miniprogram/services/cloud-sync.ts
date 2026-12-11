import {
  DEFAULT_CLOUD_ENV_ID,
  HOLIDAY_CONFIGS_COLLECTION,
  SHARED_SCHEDULES_COLLECTION,
  USER_SCHEDULES_COLLECTION,
} from '../config/cloud';
import type {
  CycleRule,
  DateKey,
  PartnerProfile,
  ScheduleDatabase,
  ShiftType,
} from '../models/types';
import { setRemoteHolidays } from './calendar-meta';
import { PARTNER_EMOJIS } from './palette';
import { extractOverridesAndNotes } from './schedule-engine';
import type { ScheduleRepository } from './schedule-repository';

export type CloudSyncStatus = 'disabled' | 'idle' | 'syncing' | 'synced' | 'error';

export interface CloudSyncState {
  status: CloudSyncStatus;
  envId: string;
  lastSyncedAt: number;
  lastError: string;
}

interface CloudSharedDoc {
  _id?: string;
  shareCode: string;
  ownerName: string;
  shifts: ShiftType[];
  cycleRules: CycleRule[];
  overrides: Record<DateKey, string | null>;
  updatedAt: number;
}

interface CloudUserDoc {
  _id?: string;
  updatedAt: number;
  payload: ScheduleDatabase;
}

const SHARE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateShareCode(length = 6): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    const idx = Math.floor(Math.random() * SHARE_CODE_ALPHABET.length);
    out += SHARE_CODE_ALPHABET[idx];
  }
  return out;
}

export function normalizeShareCode(raw: string): string {
  return (raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

/**
 * 构建对外共享的脱敏班表快照（仅包含班次/周期/单日覆盖，不包含私密单日备注）
 */
export function buildPublicShareSnapshot(db: ScheduleDatabase, shareCode: string): CloudSharedDoc {
  const { overrides } = extractOverridesAndNotes(db.dayEntries);
  const cleanOverrides: Record<DateKey, string | null> = {};
  for (const key of Object.keys(overrides)) {
    const val = overrides[key];
    if (val !== undefined) {
      cleanOverrides[key] = val;
    }
  }
  return {
    shareCode,
    ownerName: db.settings.userName || '好友',
    shifts: db.shifts,
    cycleRules: db.cycleRules,
    overrides: cleanOverrides,
    updatedAt: Date.now(),
  };
}

class CloudSyncService {
  private initializedEnvId = '';
  private userDocId = '';
  private sharedDocId = '';
  private pushTimer: ReturnType<typeof setTimeout> | null = null;
  private listeners: Array<(state: CloudSyncState) => void> = [];
  private state: CloudSyncState = {
    status: 'disabled',
    envId: DEFAULT_CLOUD_ENV_ID,
    lastSyncedAt: 0,
    lastError: '',
  };

  getState(): CloudSyncState {
    return { ...this.state };
  }

  subscribe(listener: (state: CloudSyncState) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((fn) => fn !== listener);
    };
  }

  private setState(patch: Partial<CloudSyncState>) {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) {
      try {
        fn(this.getState());
      } catch {
        // Ignore subscriber errors
      }
    }
  }

  resolveEnvId(repo: ScheduleRepository): string {
    const settings = repo.getSettings();
    return (settings.cloudEnvId || DEFAULT_CLOUD_ENV_ID || '').trim();
  }

  isReadyToSync(repo: ScheduleRepository): boolean {
    const settings = repo.getSettings();
    const envId = this.resolveEnvId(repo);
    return Boolean(settings.cloudSyncEnabled && envId);
  }

  ensureCloudInit(envId: string): { ok: boolean; reason?: string } {
    if (!envId) {
      return { ok: false, reason: '请先填写微信云开发环境 ID' };
    }
    if (typeof wx === 'undefined' || !wx.cloud || typeof wx.cloud.init !== 'function') {
      return { ok: false, reason: '当前基础库或模拟器暂不支持 wx.cloud，请切换基础库 ≥ 2.2.3 并使用正式 AppID' };
    }
    if (this.initializedEnvId !== envId) {
      try {
        wx.cloud.init({
          env: envId,
          traceUser: true,
        });
        this.initializedEnvId = envId;
        this.userDocId = '';
        this.sharedDocId = '';
      } catch (err: any) {
        return { ok: false, reason: (err && err.errMsg) || '云开发初始化失败' };
      }
    }
    return { ok: true };
  }

  private getDb(envId: string): WechatMiniprogram.Database {
    return wx.cloud.database({ env: envId });
  }

  /**
   * 本地数据变更后的防抖自动上传（1.5s）
   */
  scheduleAutoPush(repo: ScheduleRepository): void {
    if (!this.isReadyToSync(repo)) {
      this.setState({ status: 'disabled', envId: this.resolveEnvId(repo) });
      return;
    }
    if (this.pushTimer) {
      clearTimeout(this.pushTimer);
    }
    this.pushTimer = setTimeout(() => {
      this.pushTimer = null;
      this.pushLocalToCloud(repo).catch(() => {});
    }, 1500);
  }

  /**
   * 双向智能同步（按 updatedAt 时间戳合并：云端较新则拉取覆盖本地，本地较新则推送云端）
   */
  async syncNow(repo: ScheduleRepository): Promise<{ ok: boolean; direction?: 'pulled' | 'pushed' | 'unchanged'; message: string }> {
    const envId = this.resolveEnvId(repo);
    if (!envId) {
      this.setState({ status: 'disabled', envId: '', lastError: '未配置云开发环境 ID' });
      return { ok: false, message: '请先填写云开发环境 ID' };
    }

    const initRes = this.ensureCloudInit(envId);
    if (!initRes.ok) {
      this.setState({ status: 'error', envId, lastError: initRes.reason || '云开发不可用' });
      return { ok: false, message: initRes.reason || '云开发不可用' };
    }

    this.setState({ status: 'syncing', envId, lastError: '' });

    try {
      const cloudDb = this.getDb(envId);
      const col = cloudDb.collection(USER_SCHEDULES_COLLECTION);
      const res = await col.limit(1).get();
      const docs = (res && Array.isArray(res.data) ? res.data : []) as CloudUserDoc[];
      const remoteDoc = docs[0];
      const localDb = repo.getDatabase();

      if (remoteDoc && remoteDoc._id) {
        this.userDocId = remoteDoc._id;
      }

      if (remoteDoc && remoteDoc.payload && remoteDoc.updatedAt > localDb.updatedAt) {
        // 云端更新 -> 同步到本地（保留当前设备的云开关与环境ID）
        repo.applyCloudSnapshot(remoteDoc.payload);
        this.setState({ status: 'synced', envId, lastSyncedAt: Date.now(), lastError: '' });
        await Promise.all([
          this.refreshCloudPartners(repo).catch(() => {}),
          this.syncHolidayConfigs(repo).catch(() => {}),
        ]);
        return { ok: true, direction: 'pulled', message: '已从云端拉取最新排班数据' };
      }

      // 本地较新或云端尚无记录 -> 推送到云端
      await this.pushLocalToCloud(repo);
      await Promise.all([
        this.refreshCloudPartners(repo).catch(() => {}),
        this.syncHolidayConfigs(repo).catch(() => {}),
      ]);
      return { ok: true, direction: 'pushed', message: '已自动同步至微信云端' };
    } catch (err: any) {
      const msg = this.formatCloudError(err);
      this.setState({ status: 'error', envId, lastError: msg });
      return { ok: false, message: msg };
    }
  }

  /**
   * 仅上传本地数据到云端（含公开同步码脱敏快照）
   */
  async pushLocalToCloud(repo: ScheduleRepository): Promise<boolean> {
    const envId = this.resolveEnvId(repo);
    const initRes = this.ensureCloudInit(envId);
    if (!initRes.ok) {
      this.setState({ status: 'error', envId, lastError: initRes.reason || '初始化失败' });
      return false;
    }

    this.setState({ status: 'syncing', envId, lastError: '' });
    try {
      const cloudDb = this.getDb(envId);
      const col = cloudDb.collection(USER_SCHEDULES_COLLECTION);
      const localDb = repo.getDatabase();

      if (!this.userDocId) {
        const existing = await col.limit(1).get();
        if (existing && Array.isArray(existing.data) && existing.data[0] && existing.data[0]._id) {
          this.userDocId = existing.data[0]._id;
        }
      }

      const record: CloudUserDoc = {
        updatedAt: localDb.updatedAt,
        payload: localDb,
      };

      if (this.userDocId) {
        await col.doc(this.userDocId).update({ data: record });
      } else {
        const added = await col.add({ data: record });
        if (added && added._id) {
          this.userDocId = String(added._id);
        }
      }

      // 若用户已生成亲友云同步码，同步更新公开脱敏班表（不含个人备注）
      if (localDb.settings.cloudShareCode) {
        await this.publishShareSnapshot(repo, localDb.settings.cloudShareCode).catch(() => {});
      }

      this.setState({ status: 'synced', envId, lastSyncedAt: Date.now(), lastError: '' });
      return true;
    } catch (err: any) {
      this.setState({ status: 'error', envId, lastError: this.formatCloudError(err) });
      return false;
    }
  }

  /**
   * 发布或更新「我的 6 位亲友云同步码」
   */
  async ensureMyShareCode(repo: ScheduleRepository): Promise<{ ok: boolean; shareCode?: string; message: string }> {
    const envId = this.resolveEnvId(repo);
    const initRes = this.ensureCloudInit(envId);
    if (!initRes.ok) {
      return { ok: false, message: initRes.reason || '请先配置并开启微信云开发' };
    }

    let code = repo.getSettings().cloudShareCode || '';
    if (!code) {
      code = generateShareCode(6);
      repo.updateSettings({ cloudShareCode: code });
    }

    try {
      await this.publishShareSnapshot(repo, code);
      return { ok: true, shareCode: code, message: `已生成同步码 ${code}，亲友输入后可实时同步你的班表` };
    } catch (err: any) {
      return { ok: false, message: this.formatCloudError(err) };
    }
  }

  private async publishShareSnapshot(repo: ScheduleRepository, shareCode: string): Promise<void> {
    const envId = this.resolveEnvId(repo);
    const cloudDb = this.getDb(envId);
    const col = cloudDb.collection(SHARED_SCHEDULES_COLLECTION);
    const snapshot = buildPublicShareSnapshot(repo.getDatabase(), shareCode);

    if (!this.sharedDocId) {
      const res = await col.where({ shareCode }).limit(1).get();
      if (res && Array.isArray(res.data) && res.data[0] && res.data[0]._id) {
        this.sharedDocId = String(res.data[0]._id);
      }
    }

    if (this.sharedDocId) {
      await col.doc(this.sharedDocId).update({ data: snapshot });
    } else {
      const added = await col.add({ data: snapshot });
      if (added && added._id) {
        this.sharedDocId = String(added._id);
      }
    }
  }

  /**
   * 通过 6 位云同步码绑定亲友班表（并自动拉取对方最新排班）
   */
  async bindPartnerByShareCode(
    repo: ScheduleRepository,
    rawCode: string
  ): Promise<{ ok: boolean; partner?: PartnerProfile; message: string }> {
    const code = normalizeShareCode(rawCode);
    if (code.length < 4) {
      return { ok: false, message: '请输入有效的亲友云同步码' };
    }
    const envId = this.resolveEnvId(repo);
    const initRes = this.ensureCloudInit(envId);
    if (!initRes.ok) {
      return { ok: false, message: initRes.reason || '请先在「我的」页配置云开发环境 ID' };
    }

    try {
      const cloudDb = this.getDb(envId);
      const res = await cloudDb
        .collection(SHARED_SCHEDULES_COLLECTION)
        .where({ shareCode: code })
        .limit(1)
        .get();
      const doc = (res && Array.isArray(res.data) ? res.data[0] : null) as CloudSharedDoc | null;
      if (!doc || !Array.isArray(doc.shifts)) {
        return { ok: false, message: `未找到同步码「${code}」对应的排班数据` };
      }

      const existing = repo.getPartners().find((p) => p.cloudShareCode === code);
      const saved = repo.upsertPartner({
        id: existing ? existing.id : undefined,
        name: doc.ownerName || '云端亲友',
        avatarEmoji: existing
          ? existing.avatarEmoji
          : PARTNER_EMOJIS[repo.getPartners().length % PARTNER_EMOJIS.length],
        colorId: existing ? existing.colorId : 'sakura',
        shifts: doc.shifts,
        cycleRules: doc.cycleRules || [],
        overrides: doc.overrides || {},
        source: 'shared',
        cloudShareCode: code,
      });

      return { ok: true, partner: saved, message: `已绑定「${saved.name}」的云端班表` };
    } catch (err: any) {
      return { ok: false, message: this.formatCloudError(err) };
    }
  }

  /**
   * 刷新所有已绑定云同步码的亲友最新排班
   */
  async refreshCloudPartners(repo: ScheduleRepository): Promise<{ updatedCount: number; totalCloudPartners: number }> {
    const cloudPartners = repo.getPartners().filter((p) => Boolean(p.cloudShareCode));
    if (cloudPartners.length === 0) {
      return { updatedCount: 0, totalCloudPartners: 0 };
    }
    const envId = this.resolveEnvId(repo);
    const initRes = this.ensureCloudInit(envId);
    if (!initRes.ok) {
      return { updatedCount: 0, totalCloudPartners: cloudPartners.length };
    }

    const cloudDb = this.getDb(envId);
    const col = cloudDb.collection(SHARED_SCHEDULES_COLLECTION);
    let updatedCount = 0;

    for (const partner of cloudPartners) {
      if (!partner.cloudShareCode) continue;
      try {
        const res = await col.where({ shareCode: partner.cloudShareCode }).limit(1).get();
        const doc = (res && Array.isArray(res.data) ? res.data[0] : null) as CloudSharedDoc | null;
        if (doc && Array.isArray(doc.shifts) && doc.updatedAt > partner.updatedAt) {
          repo.upsertPartner({
            ...partner,
            name: doc.ownerName || partner.name,
            shifts: doc.shifts,
            cycleRules: doc.cycleRules || [],
            overrides: doc.overrides || {},
            source: 'shared',
            cloudShareCode: partner.cloudShareCode,
          });
          updatedCount++;
        }
      } catch {
        // Ignore single partner network hiccup
      }
    }

    return { updatedCount, totalCloudPartners: cloudPartners.length };
  }

  /**
   * 拉取云端 holiday_configs 集合中的 2028+ 法定节假日与调休配置并缓存到本地（支持免发版热更新）
   */
  async syncHolidayConfigs(repo: ScheduleRepository): Promise<{ ok: boolean; count: number }> {
    const envId = this.resolveEnvId(repo);
    const initRes = this.ensureCloudInit(envId);
    if (!initRes.ok) {
      return { ok: false, count: 0 };
    }

    try {
      const cloudDb = this.getDb(envId);
      const res = await cloudDb.collection(HOLIDAY_CONFIGS_COLLECTION).limit(20).get();
      const docs = (res && Array.isArray(res.data) ? res.data : []) as Array<Record<string, any>>;
      if (docs.length === 0) {
        return { ok: true, count: 0 };
      }
      const merged = extractHolidayMapFromCloudDocs(docs);
      const count = setRemoteHolidays(merged, true);
      return { ok: true, count };
    } catch {
      // 未创建 holiday_configs 集合或网络异常时静默降级使用内置数据
      return { ok: false, count: 0 };
    }
  }

  private formatCloudError(err: any): string {
    const raw = (err && (err.errMsg || err.message)) ? String(err.errMsg || err.message) : '云端请求失败';
    if (raw.includes('collection not exists') || raw.includes('-502005')) {
      return '请在云开发控制台新建 user_schedules 和 shared_schedules 集合';
    }
    if (raw.includes('env check invalid') || raw.includes('INVALID_ENV')) {
      return '云开发环境 ID 无效，请检查是否与当前 AppID 匹配';
    }
    if (raw.includes('permission denied')) {
      return '云数据库权限不足，请按指引配置集合读写权限';
    }
    return raw.length > 48 ? raw.slice(0, 48) + '...' : raw;
  }
}

const HOLIDAY_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * 兼容两种云端文档格式：
 * 1) { year: 2028, holidays: { "2028-01-01": "休", ... } }
 * 2) 直接平铺日期键 { "2028-01-01": "休", ... }
 */
export function extractHolidayMapFromCloudDocs(
  docs: Array<Record<string, any>>
): Record<DateKey, '休' | '班'> {
  const merged: Record<DateKey, '休' | '班'> = {};
  for (const doc of docs || []) {
    if (!doc || typeof doc !== 'object') continue;
    const source = doc.holidays && typeof doc.holidays === 'object' ? doc.holidays : doc;
    for (const key of Object.keys(source)) {
      const val = source[key];
      if (HOLIDAY_DATE_RE.test(key) && (val === '休' || val === '班')) {
        merged[key] = val;
      }
    }
  }
  return merged;
}

let singletonCloudSync: CloudSyncService | null = null;

export function getCloudSyncService(): CloudSyncService {
  if (!singletonCloudSync) {
    singletonCloudSync = new CloudSyncService();
  }
  return singletonCloudSync;
}
