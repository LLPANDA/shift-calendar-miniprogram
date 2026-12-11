import {
  getPosterLogicalSize,
  renderPosterToCanvas,
} from '../../services/poster-renderer';
import type { MutualPosterTheme, PosterPayload } from '../../services/poster-renderer';

Component({
  options: {
    styleIsolation: 'apply-shared',
  },

  properties: {
    visible: {
      type: Boolean,
      value: false,
    },
    payload: {
      type: Object,
      value: null as PosterPayload | null,
    },
  },

  data: {
    canvasWidth: 750,
    canvasHeight: 1020,
    previewUrl: '',
    rendering: false,
    errorMsg: '',
    isMutualPoster: false,
    mutualTheme: 'meadow_calendar' as MutualPosterTheme,
  },

  observers: {
    'visible, payload'(visible: boolean, payload: PosterPayload | null) {
      if (!visible || !payload) {
        return;
      }
      const isMutual = payload.kind === 'mutual';
      const nextTheme: MutualPosterTheme =
        isMutual && payload.theme ? payload.theme : this.data.mutualTheme;
      const effectivePayload: PosterPayload = isMutual
        ? { ...payload, theme: nextTheme }
        : payload;

      this.setData({ isMutualPoster: isMutual, mutualTheme: nextTheme });
      this.startRender(effectivePayload);
    },
  },

  methods: {
    onClose() {
      this.triggerEvent('close');
    },

    noop() {},

    onSelectMutualTheme(e: WechatMiniprogram.CustomEvent<{}, {}, { theme: MutualPosterTheme }>) {
      const theme = e.currentTarget.dataset.theme;
      if (!theme || theme === this.data.mutualTheme) return;
      const payload = this.properties.payload as PosterPayload | null;
      if (!payload || payload.kind !== 'mutual') return;

      this.setData({ mutualTheme: theme });
      this.startRender({ ...payload, theme });
    },

    startRender(payload: PosterPayload) {
      const size = getPosterLogicalSize(payload);
      this.setData(
        {
          canvasWidth: size.width,
          canvasHeight: size.height,
          previewUrl: '',
          rendering: true,
          errorMsg: '',
        },
        () => {
          setTimeout(() => this.generatePoster(payload), 60);
        }
      );
    },

    generatePoster(payload: PosterPayload) {
      const size = getPosterLogicalSize(payload);
      const query = this.createSelectorQuery();
      query
        .select('#posterCanvas')
        .fields({ node: true, size: true })
        .exec((res) => {
          const item = res && res[0];
          if (!item || !item.node) {
            this.setData({ rendering: false, errorMsg: '画布初始化失败，请重试' });
            return;
          }

          const canvas = item.node as WechatMiniprogram.Canvas;
          const ctx = canvas.getContext('2d');
          const dpr = 2;

          canvas.width = size.width * dpr;
          canvas.height = size.height * dpr;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

          try {
            renderPosterToCanvas(ctx, payload);
            wx.canvasToTempFilePath(
              {
                canvas,
                x: 0,
                y: 0,
                width: size.width,
                height: size.height,
                destWidth: size.width * dpr,
                destHeight: size.height * dpr,
                fileType: 'png',
                quality: 1,
                success: (fileRes) => {
                  this.setData({
                    previewUrl: fileRes.tempFilePath,
                    rendering: false,
                  });
                },
                fail: () => {
                  this.setData({
                    rendering: false,
                    errorMsg: '图片导出失败，请重试',
                  });
                },
              },
              this
            );
          } catch {
            this.setData({
              rendering: false,
              errorMsg: '绘制班表图时发生异常',
            });
          }
        });
    },

    onSaveToAlbum() {
      const filePath = this.data.previewUrl;
      if (!filePath) return;

      wx.saveImageToPhotosAlbum({
        filePath,
        success: () => {
          wx.showToast({ title: '已保存到相册', icon: 'success' });
        },
        fail: (err) => {
          if (err && err.errMsg && err.errMsg.includes('auth deny')) {
            wx.showModal({
              title: '需要相册写入权限',
              content: '请在设置中开启「保存到相册」权限，即可保存高清班表图片。',
              confirmText: '去开启',
              success: (res) => {
                if (res.confirm) {
                  wx.openSetting();
                }
              },
            });
          } else {
            wx.showToast({ title: '保存未完成', icon: 'none' });
          }
        },
      });
    },
  },
});
