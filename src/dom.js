/**
 * 创建微应用使用的document代理。
 * 目前只需要代理createElement，用于捕获style-loader动态创建的style元素。
 *
 * @param {Function} onStyleCreated style元素创建后的处理函数
 */
export function createMicroDocument (onStyleCreated) {
  const rawDocument = window.document

  return new Proxy(rawDocument, {
    get (target, key) {
      if (key === 'createElement') {
        return function createElement (tagName, ...args) {
          const element = target.createElement(tagName, ...args)
          if (
            typeof tagName === 'string' &&
            tagName.toLowerCase() === 'style'
          ) {
            onStyleCreated?.(element)
          }
          return element
        }
      }

      const value = Reflect.get(target, key, target)
      return typeof value === 'function' ? value.bind(target) : value
    },
  })
}
