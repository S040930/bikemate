(function () {
    const BIKEMATE_BUILD_ID = '20260415-2';
    window.__BIKEMATE_BUILD_ID__ = BIKEMATE_BUILD_ID;
    if (!window.__AMAP_KEY__) {
        window.__AMAP_KEY__ = '25f7f5b7e5ab7cb0a6c95c24abe64882';
    }

    const isGitHubPagesHost = (hostname) => typeof hostname === 'string' && hostname.endsWith('.github.io');
    const canUseLocalApiHost = (hostname) => {
        if (!hostname) return false;
        const isLoopback = ['localhost', '127.0.0.1', '::1'].includes(hostname);
        const isLanIp = /^10\./.test(hostname) || /^192\.168\./.test(hostname) || /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname);
        return isLoopback || isLanIp;
    };

    const resolveApiBase = () => {
        if (typeof window === 'undefined') return '';
        if (window.API_BASE) return window.API_BASE;
        const custom = (window.__API_BASE_URL__ || '').trim();
        if (custom) return custom.replace(/\/$/, '');
        const { protocol, hostname, port } = window.location;
        if (protocol === 'file:') return 'http://localhost:8080';
        if (canUseLocalApiHost(hostname)) {
            const targetPort = '8080';
            const finalPort = port && port !== targetPort ? targetPort : port;
            const portSegment = finalPort ? `:${finalPort}` : '';
            return `${protocol}//${hostname}${portSegment}`;
        }
        if (isGitHubPagesHost(hostname)) {
            return '';
        }
        return '';
    };
    const API_BASE = resolveApiBase();
    window.API_BASE = API_BASE;
    const AMAP_KEY_CACHE = 'amap-key-cache';
    const CACHE_TTL = 1000 * 60 * 60 * 24; // 24 hours
    let amapLoadPromise = null;
    let amapLoadResolver = null;

    const setStatus = (message) => {
        const statusEl = document.getElementById('map-status');
        if (statusEl) {
            statusEl.textContent = message;
        }
    };

    const getCachedKey = () => {
        try {
            const cached = localStorage.getItem(AMAP_KEY_CACHE);
            if (!cached) return '';
            const parsed = JSON.parse(cached);
            if (parsed?.key && parsed?.ts && Date.now() - parsed.ts < CACHE_TTL) {
                return parsed.key;
            }
        } catch (err) {
            console.warn('Failed to read cached AMap key', err);
        }
        return '';
    };

    const cacheKey = (key) => {
        if (!key) return;
        try {
            localStorage.setItem(AMAP_KEY_CACHE, JSON.stringify({ key, ts: Date.now() }));
        } catch (err) {
            console.warn('Failed to cache AMap key', err);
        }
    };

    const resolveAmapKey = () => {
        const bundledKey = (window.__AMAP_KEY__ || '').trim();
        const cached = getCachedKey();

        // Always prefer the current bundled JS key so GitHub Pages does not get stuck on a stale localStorage cache.
        if (bundledKey) {
            if (cached && cached !== bundledKey) {
                console.warn(`AMap key cache mismatch detected; replacing cached key with bundled key for build ${BIKEMATE_BUILD_ID}.`);
            }
            cacheKey(bundledKey);
            return Promise.resolve(bundledKey);
        }

        if (cached) return Promise.resolve(cached);

        if (API_BASE) {
            console.warn('AMap key endpoint is disabled for static-first deployment. Set window.__AMAP_KEY__ if you need to override the bundled key.');
        }

        return Promise.resolve('');
    };

    const injectScript = (key) => {
        if (!key) {
            console.error('AMap key not provided, cannot load map');
            setStatus('API key missing, cannot load map');
            return Promise.reject(new Error('Missing AMap key'));
        }
        if (window.AMap) {
            return Promise.resolve(true);
        }
        const existingScript = document.querySelector('script[data-amap-sdk]');
        if (existingScript) {
            return amapLoadPromise || Promise.resolve(true);
        }

        if (window.performanceMonitor) {
            window.performanceMonitor.start('Map API load');
        }

        // Keep the console readable, but do not swallow key/domain mismatch errors.
        const originalError = console.error;
        console.error = function(...args) {
            const message = args[0];
            if (message && typeof message === 'string') {
                if (message.includes('Unimplemented type: 3')) {
                    return;
                }
            }
            originalError.apply(console, args);
        };

        amapLoadPromise = new Promise((resolve, reject) => {
            amapLoadResolver = resolve;
            const script = document.createElement('script');
            script.type = 'text/javascript';
            script.dataset.amapSdk = 'true';
            // 只加载核心API，插件按需加载
            script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(key)}&callback=initAMap`;
            script.defer = true;
            script.onerror = function () {
                console.error('AMap API failed to load');
                setStatus('API load failed');
                amapLoadPromise = null;
                reject(new Error('Map API load failed'));
            };
            document.head.appendChild(script);
        });

        return amapLoadPromise;
    };

    // 动态加载高德地图API
    window.loadAmapApi = function () {
        if (window.AMap) {
            if (window.state) {
                window.state.apiLoaded = true;
            }
            return Promise.resolve(true);
        }
        if (amapLoadPromise) return amapLoadPromise;
        return resolveAmapKey().then(injectScript);
    };

    // 预加载地图API和资源
    window.preloadMapApi = function () {
        if (window.AMap || amapLoadPromise) return;
        resolveAmapKey().then(key => {
            if (key) {
                // 预加载地图API
                const script = document.createElement('link');
                script.rel = 'prefetch';
                script.href = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(key)}`;
                document.head.appendChild(script);
                
                // 预加载常用插件
                const pluginScript = document.createElement('link');
                pluginScript.rel = 'prefetch';
                pluginScript.href = `https://webapi.amap.com/ui/1.1/main.js`;
                document.head.appendChild(pluginScript);
                
                // 预加载地图样式
                const styleScript = document.createElement('link');
                styleScript.rel = 'prefetch';
                styleScript.href = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(key)}&style=normal`;
                document.head.appendChild(styleScript);
            }
        });
    };

    window.initAMap = function () {
        console.log(`AMap API loaded successfully (BikeMate build ${BIKEMATE_BUILD_ID})`);

        if (window.performanceMonitor) {
            window.performanceMonitor.end('Map API load');
        }

        if (window.state) {
            window.state.apiLoaded = true;
        }

        // Load AMap UI library after core API is ready
        const uiScript = document.createElement('script');
        uiScript.src = 'https://webapi.amap.com/ui/1.1/main.js';
        uiScript.onload = function() {
            console.log('AMap UI loaded');
        };
        uiScript.onerror = function() {
            console.warn('AMap UI failed to load (optional)');
        };
        document.head.appendChild(uiScript);

        window.dispatchEvent(new Event('amap-ready'));
        if (amapLoadResolver) {
            amapLoadResolver(true);
            amapLoadPromise = Promise.resolve(true);
        }
    };
})();
