const handleDevServerSocketErrors = require('./plugins/handle-dev-server-socket-errors');

module.exports = {
  publicPath: 'http://localhost:3006/',
  outputDir: 'vue2',
  productionSourceMap: false,
  devServer: {
    hot: true,
    disableHostCheck: true,
    port: 3006,
    overlay: {
      warnings: false,
      errors: true,
    },
    before (app, server) {
      handleDevServerSocketErrors(server)
    },
    headers: {
      'Access-Control-Allow-Origin': '*',
    },
  },
  lintOnSave: false,

  // 自定义webpack配置
  configureWebpack: {
    output: {
      jsonpFunction: `webpackJsonp-vue2`,
    }
  },
}
