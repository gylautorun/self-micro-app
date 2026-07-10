(function () {
  var detail = {
    type: 'base-dynamic-script-loaded',
    src: document.currentScript && document.currentScript.src,
    requestEnv: document.currentScript && document.currentScript.dataset.requestEnv,
    time: Date.now(),
  }

  window.__BASE_DYNAMIC_SCRIPT_CHECK__ = detail
  window.dispatchEvent(new CustomEvent('base-dynamic-script-loaded', { detail: detail }))
  console.log('[base dynamic script]', detail)
})()
