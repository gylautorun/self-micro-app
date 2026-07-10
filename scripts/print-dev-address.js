const http = require('http')
const services = require('./dev-services')

const timeoutAt = Date.now() + 120000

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
    console.log('\nAll applications are ready. Open the base app: http://localhost:3000/\n')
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
