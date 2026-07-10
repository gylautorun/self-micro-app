# src 微应用设计架构

本文以当前 `src` 目录的实现为准，说明微应用从注册、加载、解析、挂载到卸载的完整流程，并说明沙箱、样式隔离和数据通信如何参与这条主流程。

## 一、设计目标

这个项目是一个用于学习微前端原理的简化实现，核心目标是：

- 基座通过 `<micro-app>` 自定义元素加载微应用。
- 微应用以远程 HTML 地址作为入口。
- 微应用的 HTML、CSS、JS 被加载到基座页面中执行，而不是创建 iframe。
- 微应用 JS 在代理的 `window` 环境中执行。
- 微应用样式增加 `micro-app[name=xxx]` 前缀，限制样式影响范围。
- 基座和微应用之间提供单向、明确的数据通信通道。

整体设计可以概括为：

```text
CustomElement + HTML Entry + JS Sandbox + CSS Scope + Event Center
```

## 二、模块职责

| 模块                  | 主要职责                                                  | 关键对象或方法                                                         |
| --------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------- |
| `src/index.js`      | 对外入口、注册自定义元素、拦截基座向子应用传递的对象数据  | `SimpleMicroApp.start()`、`setAttribute()`                         |
| `src/element.js`    | 定义`<micro-app>`，连接 DOM 生命周期和应用实例          | `connectedCallback()`、`disconnectedCallback()`                    |
| `src/app.js`        | 管理单个微应用实例和应用生命周期                          | `CreateApp`、`mount()`、`unmount()`                              |
| `src/source.js`     | 请求 HTML，提取和缓存 CSS、JS，处理静态资源               | `loadHtml()`、`extractSourceDom()`                                 |
| `src/dom.js`        | 给微应用提供`document` 代理，捕获动态创建的 `<style>` | `createMicroDocument()`                                              |
| `src/sandbox.js`    | 创建微应用`window` 代理，隔离全局变量并包装异步回调     | `SandBox`、`execScript()`                                          |
| `src/scoped-css.js` | 为 CSS 选择器添加微应用前缀                               | `scopedCSS()`                                                        |
| `src/data.js`       | 基座和微应用之间的发布订阅及事件通信                      | `EventCenter`、`EventCenterForBaseApp`、`EventCenterForMicroApp` |
| `src/utils.js`      | 请求远程资源                                              | `fetchSource()`                                                      |

### 模块依赖关系

```mermaid
flowchart TD
    Index["src/index.js<br/>公共入口"]
    Element["src/element.js<br/>Custom Element"]
    App["src/app.js<br/>CreateApp"]
    Source["src/source.js<br/>HTML 资源解析"]
    Dom["src/dom.js<br/>document 代理"]
    Sandbox["src/sandbox.js<br/>JS 沙箱"]
    Scoped["src/scoped-css.js<br/>样式隔离"]
    Data["src/data.js<br/>数据通信"]
    Utils["src/utils.js<br/>fetchSource"]

    Index --> Element
    Index --> Data
    Element --> App
    App --> Source
    App --> Sandbox
    Source --> Utils
    Source --> Scoped
    Sandbox --> Dom
    Sandbox --> Scoped
    Sandbox --> Data
    Data --> App
```

## 三、应用入口

基座先引入 `src/index.js`，调用：

```js
SimpleMicroApp.start()
```

`start()` 会调用 `defineElement()`，注册名为 `micro-app` 的自定义元素。注册完成后，基座可以像使用普通 HTML 元素一样使用微应用：

```jsx
<micro-app
  name="vue3-app"
  url="http://localhost:3004/"
/>
```

这里的 `name` 有两个作用：

1. 作为应用实例和通信事件的唯一标识。
2. 作为 CSS 隔离前缀的一部分，例如 `micro-app[name=vue3-app]`。

## 四、加载和挂载流程

### 4.1 生命周期流程

```mermaid
sequenceDiagram
    participant Base as 基座应用
    participant CE as micro-app 自定义元素
    participant App as CreateApp
    participant Source as source.js
    participant Server as 微应用服务
    participant Sandbox as sandbox.js
    participant Child as 微应用 JS

    Base->>CE: 插入 <micro-app name url>
    CE->>App: connectedCallback() 创建实例
    App->>Sandbox: new Sandbox(name)
    App->>Source: loadHtml(app)
    Source->>Server: fetch(url)
    Server-->>Source: 返回 HTML
    Source->>Source: 替换 head/body 标签
    Source->>Source: 提取 link、style、script
    Source->>Server: 请求远程 CSS
    Source->>Server: 请求远程 JS
    Source->>App: 两类资源都完成后触发 mount()
    App->>CE: 克隆并插入微应用 DOM
    App->>Sandbox: start()
    App->>Sandbox: execScript(code)
    Sandbox->>Child: 在代理 window 中执行
    Child-->>CE: 创建组件并渲染
    App-->>CE: status = mounted
```

### 4.2 `CreateApp` 的状态

`src/app.js` 中的应用状态用于描述当前加载阶段：

```mermaid
stateDiagram-v2
    [*] --> created: 创建实例
    created --> loading: 请求 HTML 和资源
    loading --> mounted: CSS、JS 都加载完成并 mount
    mounted --> unmount: 自定义元素被移除
    loading --> unmount: 加载期间被移除
    unmount --> [*]
```

当前实现中，`source.js` 分别处理 CSS 和 JS。`CreateApp.onLoad()` 每完成一类资源就执行一次，只有 `loadCount === 2` 时才真正挂载应用。因此即使其中一类资源不存在，也会通过无资源分支补齐一次完成通知。

### 4.3 HTML 解析

`loadHtml()` 获得微应用 HTML 后，会进行以下处理：

1. 将 `<head>` 替换为 `<micro-app-head>`。
2. 将 `<body>` 替换为 `<micro-app-body>`。
3. 将字符串转换为临时 DOM。
4. 递归提取 `<link>`、`<style>`、`<script>`。
5. 删除原始资源标签，避免浏览器直接执行或加载。
6. 将 CSS 和 JS 内容放入 `app.source` 缓存。
7. 所有资源完成后交给 `CreateApp.mount()`。

```mermaid
flowchart LR
    HTML[远程 HTML]
    Parse[字符串转 DOM]
    Head[head -> micro-app-head]
    Body[body -> micro-app-body]
    Link[link stylesheet]
    Style[style]
    Script[script]
    CSS[请求并缓存 CSS]
    JS[请求并缓存 JS]
    Mount[CreateApp.mount]

    HTML --> Parse
    Parse --> Head
    Parse --> Body
    Parse --> Link
    Parse --> Style
    Parse --> Script
    Link --> CSS
    Style --> CSS
    Script --> JS
    CSS --> Mount
    JS --> Mount
```

## 五、DOM 挂载和脚本执行

`CreateApp.mount()` 不会直接使用原始 HTML，而是：

1. 克隆 `source.html`。
2. 将克隆节点放入 `DocumentFragment`。
3. 把 fragment 插入 `<micro-app>` 容器。
4. 启动当前应用的沙箱。
5. 依次执行缓存中的脚本。

脚本执行顺序很重要：必须先把微应用根节点放进容器，再执行 Vue、React 等框架的 mount 代码，否则微应用找不到自己的挂载节点。

```mermaid
flowchart TD
    Cached[缓存的 HTML 和 JS]
    Clone["cloneNode(true)"]
    Fragment[DocumentFragment]
    Container[插入 micro-app 容器]
    Start[Sandbox.start]
    Exec[Sandbox.execScript]
    Render[Vue/React 渲染]

    Cached --> Clone --> Fragment --> Container --> Start --> Exec --> Render
```

## 六、JS 沙箱

### 6.1 代理 window

`SandBox` 使用 `Proxy` 创建 `proxyWindow`：

- 微应用自己设置的变量写入 `microWindow`，不会直接污染真实 `window`。
- 读取不到的属性再回退到真实 `window`。
- `document` 使用 `src/dom.js` 提供的代理。
- `globalThis` 指向当前微应用的代理 window，避免 webpack 运行时绕过代理。
- 微应用的 `microApp` 对象用于数据通信。

```mermaid
flowchart LR
    ChildCode[微应用代码]
    ProxyWindow[proxyWindow]
    MicroWindow[microWindow]
    RawWindow[真实 window]
    MicroDocument[代理 document]
    RealDocument[真实 document]

    ChildCode --> ProxyWindow
    ProxyWindow -->|优先读取| MicroWindow
    ProxyWindow -->|未找到时回退| RawWindow
    MicroWindow -->|document| MicroDocument
    MicroDocument -->|非 createElement 操作| RealDocument
```

### 6.2 脚本绑定作用域

`execScript()` 使用 `new Function()` 包装脚本，并通过 `with(window)` 把微应用代码的全局查找指向 `proxyWindow`：

```js
with (window) {
  // 微应用脚本
}
```

实际执行时传入的是当前沙箱的 `proxyWindow`，因此微应用脚本中的 `window`、`self`、`document` 和 `globalThis` 都会优先落到微应用代理环境。

### 6.3 沙箱上下文栈

`SandboxManager.sandboxStack` 支持沙箱嵌套执行。执行脚本、定时器回调和事件回调时，都会把当前沙箱压入栈中；执行完成后再恢复之前的上下文。

```mermaid
sequenceDiagram
    participant Event as 定时器/事件
    participant Manager as SandboxManager
    participant Sandbox as 当前 Sandbox
    participant Code as 微应用回调

    Event->>Manager: pushSandboxContext(sandbox)
    Manager->>Sandbox: activeSandbox = sandbox
    Sandbox->>Code: 执行回调
    Code-->>Sandbox: 返回
    Sandbox->>Manager: popSandboxContext(sandbox)
    Manager->>Manager: 恢复上一个上下文
```

### 6.4 异步资源和回调

沙箱包装了以下全局 API：

- `addEventListener` / `removeEventListener`
- `setTimeout` / `clearTimeout`
- `setInterval` / `clearInterval`
- `requestAnimationFrame` / `cancelAnimationFrame`
- `queueMicrotask`

包装的目的不是阻止异步执行，而是让回调执行时重新进入对应的微应用沙箱，并在卸载时清理未释放的监听器和定时器。

## 七、样式隔离

当前样式隔离有两条入口：

### 7.1 静态样式

HTML 中的 `<style>` 和远程 `<link rel="stylesheet">` 会在 `source.js` 中进入 `scopedCSS()`：

```text
.actions button { ... }
```

转换为：

```css
micro-app[name=vue3-app] .actions button { ... }
```

### 7.2 style-loader 动态样式

Vue3、React 等开发构建通常使用 `style-loader`。它不会把 CSS 直接放进 HTML，而是在 JS 执行期间动态创建 `<style>`：

```mermaid
sequenceDiagram
    participant Child as 微应用 JS
    participant Dom as dom.js
    participant CSS as scoped-css.js
    participant Style as 动态 style

    Child->>Dom: document.createElement('style')
    Dom->>CSS: scopedCSS(style, appName)
    CSS->>Style: 注册内容变化监听
    Child->>Style: 写入 CSS 文本
    CSS->>Style: 读取 cssRules 并增加前缀
```

`src/scoped-css.js` 使用临时 `templateStyle` 让浏览器先解析 CSS，再遍历 `CSSRuleList` 修改选择器。目前重点处理：

- 普通样式规则。
- `@media` 规则。
- `@supports` 规则。
- `html`、`body`、`:root` 和 `*` 等顶层选择器。

样式隔离的边界是“子应用样式不影响基座”。基座的全局样式仍可能影响子应用，因为当前实现没有使用 Shadow DOM 或 iframe。

## 八、数据通信

### 8.1 基座向微应用发送数据

基座调用：

```js
microAppElement.setAttribute('data', {
  name: '来自基座的数据',
})
```

`src/index.js` 重写了 `Element.prototype.setAttribute()`。当目标是 `<micro-app>` 且属性名为 `data` 时，不再把对象转换成 `[object Object]`，而是交给 `EventCenterForBaseApp` 发布。

微应用通过以下方法接收：

```js
window.microApp.addDataListener(callback)
window.microApp.removeDataListener(callback)
```

### 8.2 微应用向基座发送数据

微应用调用：

```js
window.microApp.dispatch({
  framework: 'vue',
})
```

`EventCenterForMicroApp.dispatch()` 会找到当前应用的 `<micro-app>` 容器，并派发 `datachange` 自定义事件。基座监听这个事件即可获取数据。

```mermaid
sequenceDiagram
    participant Base as 基座
    participant Element as micro-app 元素
    participant Center as EventCenter
    participant Child as 微应用

    Base->>Element: setAttribute('data', object)
    Element->>Center: setData(appName, data)
    Center->>Child: addDataListener callback

    Child->>Center: microApp.dispatch(data)
    Center->>Element: dispatch CustomEvent('datachange')
    Element-->>Base: event.detail.data
```

通信方向保持为：

```text
基座 -> 指定微应用
微应用 -> 基座
微应用之间不直接通信，由基座负责中转
```

## 九、卸载流程

当 `<micro-app>` 从 DOM 中移除时，浏览器触发 `disconnectedCallback()`：

```mermaid
sequenceDiagram
    participant Base as 基座
    participant Element as micro-app
    participant App as CreateApp
    participant Sandbox as Sandbox
    participant Data as EventCenter

    Base->>Element: 移除节点
    Element->>App: disconnectedCallback()
    App->>App: status = unmount
    App->>App: container = null
    App->>Sandbox: stop()
    Sandbox->>Sandbox: 清理变量、定时器、事件
    Sandbox->>Data: 清除微应用数据监听
    App->>App: destory=true 时删除实例缓存
```

当前实现的 `destory` 拼写与 DOM 属性保持一致。如果希望完全销毁缓存，需要在元素上使用：

```html
<micro-app name="vue3-app" url="http://localhost:3004/" destory></micro-app>
```

## 十、完整架构图

```mermaid
flowchart TB
    Host[基座应用]
    Start[SimpleMicroApp.start]
    Custom["micro-app 自定义元素"]
    Instance[CreateApp]
    Load[loadHtml]
    Parse[HTML 解析与资源提取]
    CSS[scopedCSS 样式隔离]
    DOM[挂载微应用 DOM]
    Sandbox[Sandbox 代理 window]
    Script[execScript]
    Child[Vue/React 微应用]
    Data[EventCenter 数据通信]
    Unmount[unmount / stop]

    Host --> Start --> Custom
    Custom --> Instance
    Instance --> Load --> Parse
    Parse --> CSS
    Parse --> DOM
    DOM --> Sandbox --> Script --> Child
    Host <--> Data <--> Child
    Custom --> Unmount
    Unmount --> Sandbox
```

## 十一、当前实现的边界

这个项目定位是教学型简化实现，使用时需要注意：

- 样式隔离依赖 CSS 规则改写，不等同于 Shadow DOM 隔离。
- 基座全局 CSS 仍可能影响微应用。
- `fetch`、DOM、Promise 等浏览器能力没有全部代理，复杂微应用可能出现沙箱逃逸。
- 应用缓存和样式清理仍比较基础，生产环境需要补充资源生命周期管理。
- 同名 `micro-app` 实例会共享 `appInstanceMap` 的键，应保证 `name` 唯一。
- 远程微应用服务必须允许跨域访问。

## 十二、阅读源码建议顺序

建议按照下面的顺序阅读：

1. `src/index.js`：了解公共入口和基座数据入口。
2. `src/element.js`：了解自定义元素生命周期。
3. `src/app.js`：了解单个微应用实例如何加载、挂载和卸载。
4. `src/source.js`：了解 HTML、CSS、JS 的提取和缓存。
5. `src/sandbox.js`：了解代理 window、作用域绑定和异步上下文。
6. `src/dom.js` 与 `src/scoped-css.js`：了解动态样式和 CSS 规则改写。
7. `src/data.js`：了解基座和微应用之间的数据流。
