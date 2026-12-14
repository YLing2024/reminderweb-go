# 前端组件登记（COMPONENTS.md）

本文件登记 `web/src/components/` 下的可复用组件。新增或改动可复用组件时必须同笔更新本表。
每个组件文件头写 TSDoc（props 含义、默认值、注意事项、可访问性要点）。不引入 Storybook。

约定：组件均为命名导出；样式走同名 `*.module.css`。示例中的 `import` 省略 `.tsx` 后缀。

## 布局与导航

| 组件 | 用途 | 关键 props（默认值） | 最小示例 | 注意事项 |
|---|---|---|---|---|
| `HomeNav` | 首页顶部分类切换（倒计时 / 正数 / 生日），可选追加「日历」入口。| `category`、`onChange`、`hidden=false`、`onOpenCalendar?` | `<HomeNav category={c} onChange={setC} onOpenCalendar={() => nav('/calendar')} />` | `hidden` 为真时从视口隐藏但仍保留占位；「日历」不是分类，不参与选中态。|
| `SectionHeader` | 分组标题栏，支持折叠与计数。| `title`、`count`、`color`、`variant`、`collapsed`、`onToggle` | `<SectionHeader title="家人" count={3} color="#2196F3" variant="tag" collapsed={false} onToggle={fn} />` | `variant` 决定配色；折叠按钮带 `aria-expanded`。|
| `ReminderCard` | 单条提醒卡片，展示倒计时与标签色。| `item`、`today`、`tagColor=null`、`large=false`、`onOpen`、`onRequestMenu?` | `<ReminderCard item={it} today={d} onOpen={fn} />` | `onRequestMenu` 提供右键 / 长按菜单点；不可用时省略。|
| `ThemeToggle` | 明暗主题切换按钮。| 无 | `<ThemeToggle />` | 自读主题 store；带 `aria-label`。|
| `ThemeController` | 无 UI：把主题设置同步到 `document`。| 无 | `<ThemeController />` | 在应用根部挂载一次即可。|

## 日历视图

| 组件 | 用途 | 关键 props（默认值） | 最小示例 | 注意事项 |
|---|---|---|---|---|
| `MonthCalendar` | 月历网格：公历日 + 农历 + 节气 + 节日四层信息、今天/选中/事件点、休班徽标、横滑预览相邻月、折叠单周。| `displayMonth`、`today`、`selectedDate`、`dayMap`、`holidays`、`collapsed`、`onCollapseChange`、`onDateSelected`、`onMonthChange` | `<MonthCalendar displayMonth={m} today={t} selectedDate={d} dayMap={dm} holidays={hs} collapsed={c} onCollapseChange={setC} onDateSelected={setD} onMonthChange={setM} />` | 根节点带 `data-no-swipe`，移动端页面横滑不抢月历手势；展开高度按当月实际周数（4/5/6）计算，单周 92px；节气用 tertiary、节日用 primary；折叠手柄仅窄屏显示。|
| `CalendarDetailCard` | 选中日详情：农历月日、节气/节日、干支三柱、距今天数、ISO 周/星座、宜忌预览。| `date`、`today`、`holidays`、`onOpenAlmanac?` | `<CalendarDetailCard date={d} today={t} holidays={hs} onOpenAlmanac={() => nav('/almanac?date=…')} />` | 只读卡；`onOpenAlmanac` 提供时底部显示「查看黄历」入口。宜忌两侧各最多 3 条，超长省略。|
| `CalendarEventCard` | 当日事件卡：类型色竖条、标题、发生日期、备注、距今/区间第 N 天。| `occurrence`、`today`、`onOpen` | `<CalendarEventCard occurrence={o} today={t} onOpen={fn} />` | 农历事件日期用短农历格式；点击进入提醒详情。|

## 通用 UI（`ui.tsx`）

| 组件 | 用途 | 关键 props（默认值） | 最小示例 | 注意事项 |
|---|---|---|---|---|
| `IconButton` | 图标按钮，提供可访问名称。| `label`、`onClick`、`children`、`pressed=false`、`disabled=false`、`className?` | `<IconButton label="设置" onClick={fn}><SettingsIcon /></IconButton>` | `label` 必填并映射为 `aria-label`。|
| `Toggle` | 开关。| `checked`、`onChange`、`label?`、`disabled=false` | `<Toggle checked={on} onChange={setOn} label="自动同步" />` | `role="switch"`；`label` 用于可访问名称。|
| `MenuOverlay` | 弹出菜单（可锚定坐标）。| `open`、`items`、`onClose`、`anchor?` | `<MenuOverlay open={o} items={items} onClose={fn} />` | Esc 关闭；`MenuItem={key,label,danger?,icon?,onSelect}`。|
| `ConfirmDialog` | 二次确认对话框（可要求输入指定词）。| `open`、`title`、`message`、`confirmText='确定'`、`cancelText='取消'`、`danger=false`、`requireText?`、`onConfirm`、`onCancel` | `<ConfirmDialog open={o} title="删除" message="确定删除？" danger onConfirm={fn} onCancel={fn2} />` | `role="dialog"` + `aria-modal`；`requireText` 需原样输入才可确认。|

## 认证与会话

| 组件 | 用途 | 关键 props（默认值） | 最小示例 | 注意事项 |
|---|---|---|---|---|
| `AppLockGate` | 应用锁：锁定态下渲染解锁门。| `children` | `<AppLockGate><App /></AppLockGate>` | 未设置锁时直接透传 `children`。|
| `UnlockForm` | 应用解锁表单。| `stored`、`onUnlock` | `<UnlockForm stored={s} onUnlock={fn} />` | 由 `AppLockGate` 内部使用；口令不落日志。|
| `PasswordField` | 带显隐切换的口令输入。| `value`、`visible`、`onChange`、`onToggleVisible`、`label?`、`autoComplete?`、`autoFocus=false`、`placeholder?`、`ariaLabel?`、`disabled=false` | `<PasswordField value={v} visible={vis} onChange={setV} onToggleVisible={fn} ariaLabel="口令" />` | 显隐按钮带可访问名称；`autoComplete` 建议 `current-password`。|
| `AuthWarningBanner` | 弱口令 / 认证风险提示条。| `onDismiss` | `<AuthWarningBanner onDismiss={fn} />` | 仅在服务端报告 `authWarning` 时渲染。|
| `ServerLoginDialog` | 服务器登录对话框。| 无 | `<ServerLoginDialog />` | 通过 store 驱动显隐；提交走 `lib/api`。|
| `ServerStatusBar` | 服务器连接状态条。| 无 | `<ServerStatusBar />` | 自读 store；客户端模式下不渲染。|

## 设置与同步

| 组件 | 用途 | 关键 props（默认值） | 最小示例 | 注意事项 |
|---|---|---|---|---|
| `ModeSettings` | 服务器 / 客户端模式切换与迁移入口。| `onNotice`、`mode?`、`serverReachable?` | `<ModeSettings onNotice={fn} />` | `mode` / `serverReachable` 可注入（测试 / SSR）；缺省读 store。|
| `ServerSettings` | 服务器模式设置面板。| `onNotice` | `<ServerSettings onNotice={fn} />` | 口令类字段只写不读。|
| `WebDavSettings` | WebDAV / 自动同步总设置面板。| `onNotice`、`mode?` | `<WebDavSettings onNotice={fn} />` | 含中继开关；凭据不回显。|
| `CloudBackupList` | 云端备份列表（恢复 / 删除）。| `files`、`onRestore`、`onDelete`、`busy` | `<CloudBackupList files={fs} onRestore={fn} onDelete={fn2} busy={b} />` | 供 `WebDavSettings` 复用。|
| `SyncStatusPanel` | 同步状态摘要面板。| `loaded`、`error`、`enabled`、`status` | `<SyncStatusPanel loaded error={e} enabled={en} status={st} />` | `status` 为 null 时展示占位。|

## 黄历与择吉（对应上游 `ui/calendar/AlmanacDetailScreen.kt` / `ZejiScreen.kt` / `ZejiDetailScreen.kt`）

| 组件 | 用途 | 关键 props（默认值） | 最小示例 | 注意事项 |
|---|---|---|---|---|
| `ExplanationBubble` | 术语释义浮层：锚点上方优先、空间不足翻下方，水平夹在视口内。| `open`、`anchor`、`text`、`title?`、`onClose` | `<ExplanationBubble open={o} anchor={btnRef.current} title="值神" text={解释} onClose={fn} />` | Portal 到 `document.body` + `position: fixed`，不会被卡片 `overflow` 裁切；点外部 / Esc / 滚动关闭。对应上游 `AnchorBubble` + `ExplanationBubbleBody`。|
| `ExplainChip` | 可点开的术语胶囊；无释义时保持外观但不可点。| `text`、`explanation`、`expanded`、`onToggle`、`onDismiss`、`bubbleTitle?` | `<ExplainChip text="嫁娶" explanation={tabooExplanation('嫁娶')} expanded={open} onToggle={fn} onDismiss={fn2} />` | 同一容器内应只允许一个展开；`explanation=null` 时不出现「暂无释义」。对应上游 `ExplainChip`。|
| `AlmanacDateCard` | 黄历日期卡：大字公历日、农历月日/节气/节日、干支三柱、距今天数、周/星座/下一节气。| `date`、`today`、`almanac`、`dayInfo`、`onShiftDay` | `<AlmanacDateCard date={d} today={t} almanac={a} dayInfo={i} onShiftDay={fn} />` | 周末日号用主题色；`onShiftDay` 只应由滑轨当前页提供。对应上游 `AlmanacDateCard`。|
| `AlmanacDateRail` | 三页滑轨：上一天/当天/下一天并排，跟手横移，松手补满一页切日；箭头直接切日。| `date`、`today`、`almanac`、`dayInfo`、`previous`、`next`、`onShiftDay` | `<AlmanacDateRail date={d} today={t} almanac={a} dayInfo={i} previous={p} next={n} onShiftDay={fn} />` | 相邻两天由父组件预计算，拖拽过程不重算黄历；提交阈值见 `lib/swipe.ts`。对应上游 `AlmanacDateCardRail`。|
| `AlmanacTabooCard` | 宜/忌词条 + 「择日」入口。| `recommends`、`avoids`、`onZejiClick` | `<AlmanacTabooCard recommends={yi} avoids={ji} onZejiClick={fn} />` | 「宜」用 error 色徽标，「忌」用 onSurface 色；空列表由数据层统一成「无」。对应上游 `AlmanacTabooCard`。|
| `AlmanacInfoCard` | 黄历信息：值神/星宿/建除/五行、吉神宜趋、凶神宜忌、冲煞/胎神、五方位、彭祖百忌。| `almanac` | `<AlmanacInfoCard almanac={a} />` | 单值格整格可点，神煞/彭祖逐词条可点；未收录神名不可点。对应上游 `AlmanacInfoCard`。|
| `HourLuckCard` | 十二时辰吉凶：十二列「干支 + 吉凶」，当前时辰高亮，点列看钟点与宜忌。| `hours`、`highlightIndex` | `<HourLuckCard hours={a.hours} highlightIndex={currentHourIndex(h)} />` | 非今天传 `-1`；12 列在 375px 下仍单行不溢出。对应上游 `HourLuckCard`。|

## 分享与导出

| 组件 | 用途 | 关键 props（默认值） | 最小示例 | 注意事项 |
|---|---|---|---|---|
| `ShareImageDialog` | 分享图预览与“下载 PNG”。| `item`、`today`、`tagColor`、`onClose` | `<ShareImageDialog item={it} today={d} tagColor={c} onClose={fn} />` | 画布带 `aria-label="分享图预览"`；下载走 `lib/download`。|

## 其它

| 组件 | 用途 | 关键 props | 最小示例 | 注意事项 |
|---|---|---|---|---|
| `LunarGate` | 农历数据就绪前占位。| `children` | `<LunarGate><App /></LunarGate>` | 需要农历时才触发按需载入。|
| `ErrorFallback` | 渲染错误回退界面。| `message` | `<ErrorFallback message={m} />` | 由 `ErrorBoundary` 内部使用。|
| `UnhandledErrorNotice` | 未捕获错误提示条。| 无 | `<UnhandledErrorNotice />` | 监听全局 `error` / `unhandledrejection`。|
| `icons.tsx` | 共用 SVG 图标集合。| `IconProps = {width?,height?,className?}` | `<SettingsIcon width={20} height={20} />` | 图标默认 `aria-hidden`；可访问名称由外层按钮提供。|

> `ErrorBoundary` / `ThemeController` 等以副作用为主的组件不额外登记 props；测试文件 `*.test.tsx` 不登记。
