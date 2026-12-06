// Fixed browser text encodings. The input is data, never JavaScript source.
export function encodeJavaScript(operation, text) {
  switch (operation) {
    case 'url-component':
      return encodeURIComponent(text).replace(/[!'()*]/g, c =>
        '%' + c.charCodeAt(0).toString(16).toUpperCase());
    case 'base64-utf8': {
      const bytes = new TextEncoder().encode(text);
      let binary = '';
      for (const byte of bytes) binary += String.fromCharCode(byte);
      const encoded = btoa(binary);
      const decoded = new TextDecoder('utf-8', { ignoreBOM: true })
        .decode(Uint8Array.from(atob(encoded), value => value.charCodeAt(0)));
      return 'Base64: ' + encoded + '\nDecoded: ' + decoded;
    }
    case 'json-string': return JSON.stringify(text);
    default: return null;
  }
}
