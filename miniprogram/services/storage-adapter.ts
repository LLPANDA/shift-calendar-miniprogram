/**
 * 数据存储抽象层（Storage Adapter）
 *
 * V1 默认使用 LocalStorageAdapter（微信本地 Storage，零后端、断网可用）。
 * 后续演进至 V2 微信云开发（CloudBase）时，只需实现 CloudBaseStorageAdapter
 * 并在 schedule-repository.ts 中切换注入，页面与业务逻辑零改动。
 */

export interface IStorageAdapter {
  readonly driverName: 'local' | 'memory' | 'cloudbase';
  get<T>(key: string): T | null;
  set<T>(key: string, value: T): void;
  remove(key: string): void;
  /**
   * 预留给云同步适配器的异步拉取/推送钩子
   */
  syncFromRemote?: () => Promise<void>;
  syncToRemote?: () => Promise<void>;
}

/**
 * 微信小程序本地存储实现
 */
export class LocalStorageAdapter implements IStorageAdapter {
  readonly driverName = 'local' as const;

  get<T>(key: string): T | null {
    try {
      const value = wx.getStorageSync<T>(key);
      if (value === '' || value === undefined || value === null) {
        return null;
      }
      return value;
    } catch {
      return null;
    }
  }

  set<T>(key: string, value: T): void {
    try {
      wx.setStorageSync(key, value);
    } catch (err) {
      console.error('[LocalStorageAdapter] set failed:', err);
    }
  }

  remove(key: string): void {
    try {
      wx.removeStorageSync(key);
    } catch (err) {
      console.error('[LocalStorageAdapter] remove failed:', err);
    }
  }
}

/**
 * 内存存储实现（供单元测试与离线预览使用）
 */
export class MemoryStorageAdapter implements IStorageAdapter {
  readonly driverName = 'memory' as const;
  private store = new Map<string, string>();

  get<T>(key: string): T | null {
    const raw = this.store.get(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  set<T>(key: string, value: T): void {
    this.store.set(key, JSON.stringify(value));
  }

  remove(key: string): void {
    this.store.delete(key);
  }
}

/**
 * [Phase 2 预留] 微信云开发 CloudBase 存储适配器骨架
 * 启用步骤：
 * 1. 在 app.ts 中初始化 wx.cloud.init({ env: 'your-env-id' })
 * 2. 在云开发控制台创建 `shift_schedules` 集合（仅创建者可读写）
 * 3. 在 schedule-repository.ts 中将适配器切换为 CloudBaseStorageAdapter
 */
export class CloudBaseStorageAdapter extends LocalStorageAdapter {
  override readonly driverName = 'cloudbase' as any;

  async syncFromRemote(): Promise<void> {
    // TODO(Phase 2): 从 wx.cloud.database().collection('shift_schedules') 拉取并按 updatedAt 合并到本地缓存
  }

  async syncToRemote(): Promise<void> {
    // TODO(Phase 2): 将本地 ScheduleDatabase 快照防抖推送到云数据库，并同步亲友共享集合
  }
}
