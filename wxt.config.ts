import { defineConfig } from 'wxt';

export default defineConfig({
    srcDir: 'src',
    modules: ['@wxt-dev/module-react'],
    manifest: ({ browser }) => ({
        name: '__MSG_name__',
        version: '1.0.6',
        ...(browser !== 'firefox' ? { version_name: '1.0.6' } : {}),
        description: '__MSG_pluginDesc__',
        homepage_url: 'https://lemontree.one/docs/quicksearch/',
        default_locale: 'zh_CN',
        permissions: ['tabs', 'storage', 'contextMenus'],
        host_permissions: ['*://*/*'],
        action: {
            default_title: '__MSG_actionTitle__',
            default_icon: {
                16: 'img/icon-16.png',
                32: 'img/icon-32.png',
                48: 'img/icon-48.png',
                128: 'img/icon-128.png'
            }
        },
        icons: {
            16: 'img/icon-16.png',
            32: 'img/icon-32.png',
            48: 'img/icon-48.png',
            64: 'img/icon-64.png',
            128: 'img/icon-128.png'
        },
        commands: {
            'switch-pre': {
                suggested_key: {
                    default: 'Alt+Shift+P',
                    mac: 'Alt+Shift+P'
                },
                description: '__MSG_commandSwitchPre__'
            },
            'switch-next': {
                suggested_key: {
                    default: 'Alt+Shift+N',
                    mac: 'Alt+Shift+N'
                },
                description: '__MSG_commandSwitchNext__'
            }
        },
        ...(browser === 'firefox'
            ? {
                browser_specific_settings: {
                    gecko: {
                        id: 'quicksearch@lemontree.one',
                        strict_min_version: '109.0',
                        data_collection_permissions: {
                            required: ['none']
                        }
                    }
                }
            }
            : {})
    })
});
