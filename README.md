self-micro-app为简化版的[micro-app](https://jd-opensource.github.io/micro-app/docs.html#/)，主要用于学习微前端，不能用于生产环境。

源码架构说明：[src 微应用设计架构](./docs/架构篇/src微应用设计架构.md)

micro-app代码地址：[github.com/jd-opensource/micro-app](https://github.com/jd-opensource/micro-app/)

### 运行方式

1、安装依赖

```bash
yarn bootstrap
```

2、进行开发

```bash
yarn start
```

主应用访问地址：`http://localhost:3000/`

| 示例 | 主应用路由 | 独立服务 |
| --- | --- | --- |
| Vue 2 | `http://localhost:3000/vue2/` | `http://localhost:3006/` |
| React 17 | `http://localhost:3000/react17/` | `http://localhost:3001/` |
| React 18 | `http://localhost:3000/react18/` | `http://localhost:3002/` |
| React 19 | `http://localhost:3000/react19/` | `http://localhost:3003/` |
| Vue 3 | `http://localhost:3000/vue3/` | `http://localhost:3004/` |

3、构建打包

```bash
yarn build
```
