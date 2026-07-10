'use strict'

module.exports = function handleDevServerSocketErrors (devServer) {
  setImmediate(() => {
    devServer.listeningApp.on('connection', (socket) => {
      socket.on('error', (error) => {
        // Browsers routinely reset dev-server keep-alive and hot-reload sockets.
        if (error.code !== 'ECONNRESET') {
          console.error('Development server socket error:', error)
        }
      })
    })
  })
}
