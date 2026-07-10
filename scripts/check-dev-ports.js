const net = require('net')
const services = require('./dev-services')

function isPortInUse (port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: '127.0.0.1', port })

    socket.setTimeout(300)
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('timeout', () => {
      socket.destroy()
      resolve(false)
    })
    socket.once('error', () => resolve(false))
  })
}

async function checkDevPorts () {
  const results = await Promise.all(
    services.map(async service => ({ ...service, inUse: await isPortInUse(service.port) }))
  )
  const occupied = results.filter(service => service.inUse)

  if (occupied.length) {
    console.error(`Development ports already in use: ${occupied.map(service => service.port).join(', ')}`)
    process.exitCode = 1
  }
}

checkDevPorts()
