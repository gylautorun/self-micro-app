const http = require('http')
const os = require('os')
const services = require('./dev-services')

const timeoutAt = Date.now() + 120000

function getBaseAppAddresses() {
  const addresses = ['http://localhost:3000/']

  Object.values(os.networkInterfaces()).forEach(interfaces => {
    interfaces.forEach(address => {
      if (address.family === 'IPv4' && !address.internal) {
        addresses.push(`http://${address.address}:3000/`)
      }
    })
  })

  return [...new Set(addresses)]
}

function checkService({ port, path }) {
  return new Promise((resolve) => {
    const request = http.get({ host: '127.0.0.1', port, path }, (response) => {
      response.resume()
      resolve(response.statusCode < 500)
    })

    request.setTimeout(1000, () => {
      request.destroy()
      resolve(false)
    })
    request.on('error', () => resolve(false))
  })
}

async function waitForServices() {
  const results = await Promise.all(services.map(checkService))

  if (results.every(Boolean)) {
    const addresses = getBaseAppAddresses().map(address => `  ${address}`).join('\n')
    console.log(`\nAll applications are ready. Open the base app:\n${addresses}\n`)
    return
  }

  if (Date.now() >= timeoutAt) {
    console.error('Timed out waiting for all development servers to start.')
    process.exitCode = 1
    return
  }

  setTimeout(waitForServices, 500)
}

waitForServices()
