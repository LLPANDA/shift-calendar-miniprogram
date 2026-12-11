// Minimal, strict WeChat Mini Program ambient typings (zero external npm dependency)

declare namespace WechatMiniprogram {
  type IAnyObject = Record<string, any>;

  interface GeneralCallbackResult {
    errMsg: string;
  }

  interface MenuButtonBoundingClientRect {
    width: number;
    height: number;
    top: number;
    right: number;
    bottom: number;
    left: number;
  }

  interface WindowInfo {
    pixelRatio: number;
    screenWidth: number;
    screenHeight: number;
    windowWidth: number;
    windowHeight: number;
    statusBarHeight: number;
    safeArea?: {
      left: number;
      right: number;
      top: number;
      bottom: number;
      width: number;
      height: number;
    };
  }

  interface SystemInfo extends WindowInfo {
    brand: string;
    model: string;
    platform: string;
  }

  interface ShowToastOption {
    title: string;
    icon?: 'success' | 'error' | 'loading' | 'none';
    duration?: number;
    mask?: boolean;
  }

  interface ShowModalOption {
    title?: string;
    content?: string;
    showCancel?: boolean;
    cancelText?: string;
    cancelColor?: string;
    confirmText?: string;
    confirmColor?: string;
    editable?: boolean;
    placeholderText?: string;
    success?: (res: { confirm: boolean; cancel: boolean; content?: string }) => void;
    fail?: (err: GeneralCallbackResult) => void;
  }

  interface ShowActionSheetOption {
    alertText?: string;
    itemList: string[];
    itemColor?: string;
    success?: (res: { tapIndex: number }) => void;
    fail?: (err: GeneralCallbackResult) => void;
  }

  interface AddPhoneCalendarOption {
    title: string;
    startTime: number;
    endTime?: number;
    allDay?: boolean;
    description?: string;
    location?: string;
    alarm?: boolean;
    alarmOffset?: number;
    success?: (res: GeneralCallbackResult) => void;
    fail?: (err: GeneralCallbackResult) => void;
  }

  interface Canvas {
    width: number;
    height: number;
    getContext(type: '2d'): CanvasRenderingContext2D;
  }

  interface CanvasRenderingContext2D {
    fillStyle: string;
    strokeStyle: string;
    lineWidth: number;
    lineCap: string;
    lineJoin: string;
    font: string;
    textAlign: 'left' | 'right' | 'center' | 'start' | 'end';
    textBaseline: 'top' | 'hanging' | 'middle' | 'alphabetic' | 'ideographic' | 'bottom';
    globalAlpha: number;
    shadowColor: string;
    shadowBlur: number;
    shadowOffsetX: number;
    shadowOffsetY: number;
    scale(x: number, y: number): void;
    save(): void;
    restore(): void;
    clearRect(x: number, y: number, w: number, h: number): void;
    fillRect(x: number, y: number, w: number, h: number): void;
    strokeRect(x: number, y: number, w: number, h: number): void;
    beginPath(): void;
    closePath(): void;
    moveTo(x: number, y: number): void;
    lineTo(x: number, y: number): void;
    arc(x: number, y: number, r: number, startAngle: number, endAngle: number, counterclockwise?: boolean): void;
    arcTo(x1: number, y1: number, x2: number, y2: number, r: number): void;
    quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void;
    fill(): void;
    stroke(): void;
    clip(): void;
    fillText(text: string, x: number, y: number, maxWidth?: number): void;
    measureText(text: string): { width: number };
    setLineDash(segments: number[]): void;
  }

  interface NodesRef {
    fields(
      fields: { node?: boolean; size?: boolean; rect?: boolean },
      callback?: (res: any) => void
    ): SelectorQuery;
    boundingClientRect(callback?: (res: any) => void): SelectorQuery;
  }

  interface SelectorQuery {
    in(component: any): SelectorQuery;
    select(selector: string): NodesRef;
    exec(callback?: (res: any[]) => void): void;
  }

  interface CanvasToTempFilePathOption {
    canvas: Canvas;
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    destWidth?: number;
    destHeight?: number;
    fileType?: 'png' | 'jpg';
    quality?: number;
    success?: (res: { tempFilePath: string }) => void;
    fail?: (err: GeneralCallbackResult) => void;
  }

  interface SaveImageToPhotosAlbumOption {
    filePath: string;
    success?: (res: GeneralCallbackResult) => void;
    fail?: (err: GeneralCallbackResult) => void;
  }

  interface SetClipboardDataOption {
    data: string;
    success?: (res: GeneralCallbackResult) => void;
    fail?: (err: GeneralCallbackResult) => void;
  }

  interface GetClipboardDataOption {
    success?: (res: { data: string }) => void;
    fail?: (err: GeneralCallbackResult) => void;
  }

  interface Wx {
    getStorageSync<T = any>(key: string): T;
    setStorageSync(key: string, data: any): void;
    removeStorageSync(key: string): void;
    clearStorageSync(): void;
    getMenuButtonBoundingClientRect(): MenuButtonBoundingClientRect;
    getWindowInfo?: () => WindowInfo;
    getSystemInfoSync(): SystemInfo;
    showToast(option: ShowToastOption): void;
    hideToast(): void;
    showLoading(option: { title: string; mask?: boolean }): void;
    hideLoading(): void;
    showModal(option: ShowModalOption): void;
    showActionSheet(option: ShowActionSheetOption): void;
    switchTab(option: { url: string }): void;
    navigateTo(option: { url: string }): void;
    navigateBack(option?: { delta?: number }): void;
    vibrateShort(option?: { type?: 'heavy' | 'medium' | 'light' }): void;
    addPhoneCalendar(option: AddPhoneCalendarOption): void;
    createSelectorQuery(): SelectorQuery;
    canvasToTempFilePath(option: CanvasToTempFilePathOption, component?: any): void;
    saveImageToPhotosAlbum(option: SaveImageToPhotosAlbumOption): void;
    openSetting(option?: { success?: (res: any) => void }): void;
    setClipboardData(option: SetClipboardDataOption): void;
    getClipboardData(option: GetClipboardDataOption): void;
    showShareMenu(option: { withShareTicket?: boolean; menus?: string[] }): void;
  }

  interface CustomEvent<Detail = IAnyObject, Mark = IAnyObject, CurrentTargetDataset = IAnyObject> {
    type: string;
    timeStamp: number;
    detail: Detail;
    mark?: Mark;
    target: {
      id: string;
      dataset: IAnyObject;
    };
    currentTarget: {
      id: string;
      dataset: CurrentTargetDataset;
    };
  }

  interface ShareAppMessageReturn {
    title?: string;
    path?: string;
    imageUrl?: string;
  }

  interface PageInstance<D extends IAnyObject = IAnyObject> {
    data: D;
    setData(data: Partial<D> & IAnyObject, callback?: () => void): void;
    getTabBar?: () => { setData: (data: IAnyObject) => void } | null;
    createSelectorQuery(): SelectorQuery;
    [key: string]: any;
  }

  interface ComponentInstance<D extends IAnyObject = IAnyObject, P extends IAnyObject = IAnyObject> {
    data: D & P;
    properties: P;
    setData(data: Partial<D> & IAnyObject, callback?: () => void): void;
    triggerEvent(name: string, detail?: any, options?: { bubbles?: boolean; composed?: boolean; capturePhase?: boolean }): void;
    createSelectorQuery(): SelectorQuery;
    [key: string]: any;
  }
}

declare const wx: WechatMiniprogram.Wx;

declare function App<T extends Record<string, any> = Record<string, any>>(
  options: T & ThisType<T & { globalData?: Record<string, any> }>
): void;

declare function getApp<T extends Record<string, any> = Record<string, any>>(): T;

declare function Page<
  D extends Record<string, any> = Record<string, any>,
  M extends Record<string, any> = Record<string, any>
>(
  options: {
    data?: D;
    onLoad?: (query: Record<string, string | undefined>) => void;
    onShow?: () => void;
    onReady?: () => void;
    onHide?: () => void;
    onUnload?: () => void;
    onShareAppMessage?: (res: { from: string; target?: any }) => WechatMiniprogram.ShareAppMessageReturn;
  } & M & ThisType<WechatMiniprogram.PageInstance<D> & M>
): void;

declare function Component<
  D extends Record<string, any> = Record<string, any>,
  P extends Record<string, any> = Record<string, any>,
  M extends Record<string, any> = Record<string, any>
>(
  options: {
    options?: Record<string, any>;
    properties?: P;
    data?: D;
    lifetimes?: {
      created?: () => void;
      attached?: () => void;
      ready?: () => void;
      detached?: () => void;
    };
    observers?: Record<string, (...args: any[]) => void>;
    methods?: M & ThisType<WechatMiniprogram.ComponentInstance<D, any> & M>;
  } & ThisType<WechatMiniprogram.ComponentInstance<D, any> & M>
): void;
