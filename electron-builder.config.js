import { execFileSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { FuseV1Options, FuseVersion } from '@electron/fuses';

/** "1.0.0" is called 1.0 everywhere the user can see it. */
const { version } = JSON.parse(fs.readFileSync(new URL('package.json', import.meta.url), 'utf8'));
const label = version.replace(/\.0$/, '');

export default {
  appId: 'app.sounddownloader.desktop',
  productName: 'Sound Downloader Desktop',
  directories: { output: 'dist', buildResources: 'assets' },
  files: ['src/**/*', 'package.json', 'LICENSE'],
  artifactName: `Sound-Downloader-Desktop-v${label}-\${os}-\${arch}.\${ext}`,
  // Languages of the browser's own texts, for example in its form messages.
  electronLanguages: ['en-US', 'en', 'de', 'zh-CN', 'zh_CN', 'hi', 'es', 'fr', 'ar', 'bn', 'pt-PT', 'pt_PT', 'ru', 'ur'],
  compression: 'maximum',
  publish: null,

  win: { icon: 'assets/icon.ico', target: [{ target: 'nsis', arch: ['x64'] }] },
  nsis: {
    artifactName: `Sound-Downloader-Desktop-v${label}-Windows-\${arch}-Setup.\${ext}`,
    oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true, differentialPackage: false,
  },

  linux: {
    icon: 'assets/icon.png', executableName: 'sound-downloader-desktop', category: 'AudioVideo', syncDesktopName: true, synopsis: 'Downloads lists of sounds',
    maintainer: 'Sound Downloader Desktop contributors <noreply@example.com>',
    target: [{ target: 'AppImage', arch: ['x64'] }, { target: 'deb', arch: ['x64'] }],
    artifactName: `Sound-Downloader-Desktop-v${label}-Linux-\${arch}.\${ext}`,
  },
  toolsets: { appimage: '1.0.3' },

  mac: {
    icon: 'assets/icon-mac.png', category: 'public.app-category.utilities', target: [{ target: 'tar.xz', arch: ['arm64', 'x64'] }],
    artifactName: `Sound-Downloader-Desktop-v${label}-macOS-\${arch}.\${ext}`,
    // Signed without a certificate ("ad hoc"): Apple silicon starts nothing unsigned.
    identity: '-', hardenedRuntime: false,
    fileAssociations: [{ ext: ['html', 'htm'], name: 'HTML', role: 'Viewer', rank: 'Alternate' }],
  },

  async afterPack(context) {
    const { packager, electronPlatformName, appOutDir } = context;
    await packager.addElectronFuses(context, {
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
      // Windows does this silently. macOS and some Linux desktops would ask for a password.
      [FuseV1Options.EnableCookieEncryption]: electronPlatformName === 'win32',
    });
    // On a Mac the build signs by itself. Elsewhere rcodesign does it: https://github.com/indygreg/apple-platform-rs
    if (electronPlatformName === 'darwin' && process.platform !== 'darwin') {
      const app = path.join(appOutDir, `${packager.appInfo.productFilename}.app`);
      execFileSync(process.env.RCODESIGN ?? 'rcodesign', ['sign', app], { stdio: 'inherit' });
    }
  },
};
