/**
 * 微信云开发（CloudBase）配置
 *
 * 使用步骤（也可直接在小程序「我的 → 微信云同步」界面中填写环境 ID）：
 * 1. 在微信开发者工具中绑定正式 AppID，点击顶部「云开发」开通环境并复制环境 ID（如 cloud1-xxxx）；
 * 2. 将环境 ID 填入下方 DEFAULT_CLOUD_ENV_ID（或在小程序内设置）；
 * 3. 在云开发控制台 → 文档型数据库中新建集合：
 *    - user_schedules    （权限：读取和修改本人数据[PRIVATE] — 存储个人全量排班与私密备注）
 *    - shared_schedules  （权限：读取全部数据，修改本人数据[READONLY] — 仅存储亲友云同步码脱敏班次，不含备注）
 *    - holiday_configs   （可选，权限：读取全部数据，不可修改数据[ADMINWRITE] — 每年免发版热更新 2028+ 法定节假日）
 */

export const DEFAULT_CLOUD_ENV_ID = '';

export const USER_SCHEDULES_COLLECTION = 'user_schedules';
export const SHARED_SCHEDULES_COLLECTION = 'shared_schedules';
export const HOLIDAY_CONFIGS_COLLECTION = 'holiday_configs';
