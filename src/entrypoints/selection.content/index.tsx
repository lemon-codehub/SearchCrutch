import ReactDOM from 'react-dom/client';
import SelectionToolbarApp from './App';
import './style.css';

export default defineContentScript({
    matches: ['http://*/*', 'https://*/*'],
    runAt: 'document_idle',
    cssInjectionMode: 'ui',
    async main(ctx) {
        if (window.top !== window) return;
        const ui = await createShadowRootUi(ctx, {
            name: 'searchcrutch-selection-toolbar',
            position: 'overlay',
            anchor: 'html',
            onMount(container, _shadow, shadowHost) {
                shadowHost.style.cssText =
                    'all: initial !important; position: fixed !important; inset: 0 !important; z-index: 2147483647 !important; pointer-events: none !important; display: block !important; visibility: visible !important;';
                const root = ReactDOM.createRoot(container);
                root.render(<SelectionToolbarApp hostElement={shadowHost} />);
                return root;
            },
            onRemove(root) {
                root?.unmount();
            }
        });
        ui.mount();
    }
});
