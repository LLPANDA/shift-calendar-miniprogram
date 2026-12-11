/**
 * 微信云开发（CloudBase）配置
 *
 * 使用步骤（也可直接在小程序「我的 → 微信云同步」界面中填写环境 ID）：
 * 1. 在微信开发者工具中绑定正式 AppID，点击顶部「云开发」开通环境并复制环境 ID（如 cloud1-xxxx）；
 * 2. 将环境 ID 填入下方 DEFAULT_CLOUD_ENV_ID（或在小程序内设置）；
 * 3. 在云开发控制台 → 数据库中新建 2 个集合：
 *    - user_schedules    （权限：仅创建者可读写 — 存储个人全量加密/私密排班与备注）
 *    - shared_schedules  （权限：所有用户可读，仅创建者可写 — 仅存储亲友云同步码对应的班次快照，不含个人备注）
 */

export const DEFAULT_CLOUD_ENV_ID = '';

export const USER_SCHEDULES_COLLECTION = 'user_schedules';
export const SHARED_SCHEDULES_COLLECTION = 'shared_schedules';
