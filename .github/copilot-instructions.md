## Purpose

Operational guidance for AI agents working on this cinematic PDF translation SPA. No build system - direct browser deployment.

## Architecture (CRITICAL - read this first)
- **Single HTML entry**: `index.html` loads 3 JS files in order: `secure-storage.js`, `api-manager.js`, `main.js`
- **Global namespace pattern**: Each JS file attaches to `window` (e.g. `window.secureStorage`, `window.apiManager`)
- **Event wiring**: HTML uses inline onclick handlers that call global functions - DO NOT break this pattern
- **Storage security**: API keys encrypted with XOR+base64, stored as `cinematic_suite_encrypted_keys` in localStorage
- **No server**: Everything runs client-side. Translation calls AI APIs directly from browser.

## Module Communication Patterns
```js
// src/secure-storage.js exports to window
window.secureStorage = new SecureStorage();

// src/api-manager.js creates global functions called by HTML
window.showApiKeyModal = () => apiManager.showModal();
window.switchApiTab = (service) => apiManager.switchTab(service);

// src/main.js creates app controller
window.cinematicApp = new CinematicApp();
```

## File Modification Guide
**HTML (`index.html`)**: 
- Buttons use `onclick="functionName()"` - ensure global functions exist
- Modal structure: `#apiKeyModal`, `#uploadZone`, `#progressContainer`

**Storage (`src/secure-storage.js`)**:
- Storage key: `this.storageKey = 'cinematic_suite_encrypted_keys'`
- Validation patterns in `validateApiKey()` method
- API: `saveApiKey(service, key, name)`, `getAllApiKeys()`, `getApiKey(id)`, `removeApiKey(id)`

**API Manager (`src/api-manager.js`)**:
- Service tabs: gemini/openai/anthropic - add new services here
- Test functions: `testGeminiKey()`, `testOpenAIKey()`, `testAnthropicKey()`
- UI state: `this.currentService`, `updateStatusDisplay()`, `updateKeysList()`

**Styling (`assets/styles.css`)**:
- CSS variables at `:root` - modify `--primary-gold`, `--accent-blue`, `--bg-page`
- Component classes: `.cinematic-btn`, `.modal-container`, `.story-card`

## Adding New AI Service (Complete Example)
**Step 1**: Add regex to `src/secure-storage.js`:
```js
validateApiKey(key, service) {
    const patterns = {
        gemini: /^AIza[0-9A-Za-z\\-_]{35}$/,
        openai: /^sk-[a-zA-Z0-9]{48}$/,
        anthropic: /^sk-ant-[a-zA-Z0-9\\-_]{95}$/,
        claude: /^sk-ant-api03-[a-zA-Z0-9\\-_]{95}$/  // NEW SERVICE
    };
```

**Step 2**: Add test function to `src/api-manager.js`:
```js
async testClaudeKey(key) {
    try {
        const response = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
            body: JSON.stringify({ model: 'claude-3-haiku-20240307', max_tokens: 1 })
        });
        return response.status !== 401;
    } catch { return false; }
}

// Wire into testKey() method
async testKey() {
    if (this.currentService === 'claude') {
        success = await this.testClaudeKey(key);
    }
}
```

**Step 3**: Add tab to `index.html`:
```html
<button class="api-tab" onclick="switchApiTab('claude')">Claude</button>
```

## Critical Error Patterns & Fixes
**Problem**: Modal won't open
**Check**: Global function exists: `window.showApiKeyModal`
**Fix**: Ensure `src/api-manager.js` creates the global

**Problem**: API key won't save  
**Check**: `localStorage.getItem('cinematic_suite_encrypted_keys')`
**Fix**: Check browser localStorage enabled, validation regex matches

**Problem**: Styling broken
**Check**: CSS custom properties in `:root` selector
**Fix**: Modify `--primary-gold: #D4AF37` etc. in `assets/styles.css`

## External API Endpoints (for testing)
```js
// Gemini: GET with query param
fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${key}`)

// OpenAI: GET with Bearer token
fetch('https://api.openai.com/v1/models', {
    headers: { 'Authorization': `Bearer ${key}` }
})

// Anthropic: POST with x-api-key header  
fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: 'claude-3-haiku-20240307', max_tokens: 1, 
                          messages: [{ role: 'user', content: 'test' }] })
})
```

## Local Development & Testing
```powershell
# Serve locally (required for API calls)
python -m http.server 8000
# OR
npx serve .

# Open browser to http://localhost:8000
# Test: Click "SECURE SETUP" → Add test API key → Verify encryption works
```

## Debugging Commands
```js
// Enable debug mode
localStorage.setItem('cinematic_debug','true')

// Check storage contents
JSON.parse(localStorage.getItem('cinematic_suite_encrypted_keys'))

// Test encryption/decryption
const storage = window.secureStorage
const encrypted = storage.encrypt('test')
const decrypted = storage.decrypt(encrypted)
console.log('Test passed:', decrypted === 'test')

// Check global functions exist
console.log(typeof window.showApiKeyModal)  // should be 'function'
console.log(typeof window.secureStorage)    // should be 'object'

// Force cleanup sensitive data
window.secureStorage.cleanup()
```

## Quick Verification Checklist
After any change, verify:
- [ ] `index.html` opens without console errors
- [ ] All buttons clickable (no broken onclick handlers)  
- [ ] Modal opens/closes with "SECURE SETUP" button
- [ ] API key validation shows green/red border appropriately
- [ ] Storage persists across page refresh
- [ ] No API keys logged to console

## Security Notes (CRITICAL)
- `getAllApiKeys()` returns decrypted keys - NEVER log or transmit
- Storage key `cinematic_suite_encrypted_keys` - do not change without migration
- XOR encryption uses browser fingerprint - algorithm changes break existing keys
- All API calls are client-direct (CORS-dependent) - no proxy server

## Quick Reference
- **Storage API**: `window.secureStorage.saveApiKey(service, key, name)` → `{success, keyId, message}`
- **Validation**: `window.secureStorage.validateApiKey(key, service)` → `{valid, error}`
- **Global modal**: `window.showApiKeyModal()` / `window.hideApiKeyModal()`
- **CSS theme**: Modify `:root` variables in `assets/styles.css`
- **No build needed**: Direct file editing + browser refresh

## Emergency Fixes
**Broken storage**: `localStorage.removeItem('cinematic_suite_encrypted_keys')`
**Reset styles**: Check `:root` CSS custom properties for typos  
**Missing globals**: Verify script load order in `index.html`
**CORS errors**: Use local server, not file:// protocol
