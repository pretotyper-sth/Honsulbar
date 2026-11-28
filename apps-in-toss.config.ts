import { defineConfig } from '@apps-in-toss/web-framework/config';

export default defineConfig({
  appName: 'honsulbar',
  brand: {
    primaryColor: '#3182f6',
  },
  permissions: [{ name: 'contacts', access: 'read' }],
  navigationBar: {
    transparentBackground: true,
    theme: 'light',
  },
  webView: {
    allowsInlineMediaPlayback: true,
    mediaPlaybackRequiresUserAction: false,
  },
  webBundleDir: 'dist-toss',
});
