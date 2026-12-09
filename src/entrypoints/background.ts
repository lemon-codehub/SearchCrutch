import { createBackgroundController, type BackgroundApi } from '../lib/background-logic';

export default defineBackground(() => {
    const controller = createBackgroundController(browser as unknown as BackgroundApi);
    controller.register();
});
