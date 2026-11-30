# MEMORA · 圣诞记忆树

用照片和一句话点亮一棵共用的圣诞记忆树。旋转粒子树、浏览照片，也可以开启摄像头，用手势把树散成银河、预选照片和查看记忆。

[打开现有线上站点](https://memora-christmas-memory-tree.sablebuddy9.chatgpt.site/)

## 本地运行

需要 Node.js 24 或更新版本。在仓库根目录运行：

```sh
node scripts/build.mjs
node scripts/preview.mjs
```

访问 `http://127.0.0.1:3990/`。预览服务使用内存数据库和内存照片存储，重启时清除本次预览的投稿。摄像头由浏览器授权，手势识别在设备上运行。

## 部署完整网站

用 Cloudflare Workers 提供页面与 API，D1 保存记忆记录，R2 保存照片。线上访问使用 HTTPS。

1. 登录 Cloudflare，确认账号已启用 Workers、D1 和 R2。在终端运行 `npx wrangler@4 login`。
2. 在该账号建立名为 `memora-db` 的 D1 数据库，以及名为 `memora-photos` 的 R2 桶。可以在 Cloudflare 控制台创建，也可以运行下面的命令。

   ```sh
   npx wrangler@4 d1 create memora-db
   npx wrangler@4 r2 bucket create memora-photos
   ```

3. 在 `wrangler.jsonc` 中为 `DB` 添加创建结果返回的 `database_id`，并确认 `BUCKET` 的 `bucket_name` 与实际桶名一致。桶可保持私有，访问者通过 Worker 读取已公开的照片。
4. 应用初始数据库迁移，构建并部署：

   ```sh
   npx wrangler@4 d1 migrations apply memora-db --remote
   node scripts/build.mjs
   npx wrangler@4 deploy
   ```

5. 打开命令返回的 `workers.dev` 地址，确认页面和 `/api/memories` 可访问。用自己的测试照片验证上传和跨设备读取。

要从 GitHub 自动部署，先在自己的 Cloudflare 账号完成上面的首次配置，再在 Worker 的 **Settings → Build** 连接 GitHub 仓库和 `main` 分支。构建命令填 `node scripts/build.mjs`，部署命令填 `npx wrangler@4 deploy`。使用你自己站点的 `wrangler.jsonc` 配置，Worker 名称需与控制台一致。Cloudflare 账号凭据通过授权连接或受保护的构建变量配置。 [Workers Builds 配置](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) · [D1 迁移](https://developers.cloudflare.com/d1/reference/migrations/)

GitHub 保存源码。访问者的投稿存放在部署环境的 D1 和 R2 中。连接新数据库和新桶时，独立部署从空库和示例照片开始。迁移已有投稿时，在原托管站点的授权下分别迁移数据库记录和照片，并保留照片对应的记忆 ID。

## 资源归属

- Three.js 遵循 MIT 许可，文本随源码提供。
- MediaPipe Tasks Vision 遵循 Apache 2.0 许可。模型与 WASM 由部署后的 Worker 请求上游分发地址。 [许可文本](licenses/MediaPipe-Apache-2.0.txt)
- 背景音乐为 Park Sisters 演奏的门德尔松《乘着歌声的翅膀》。项目音轨剪去了片头空白和曲尾掌声，做了淡出并转为 MP3。 [录音来源](https://commons.wikimedia.org/wiki/File:4_-_On_Wings_of_Song_(Mendelssohn)_-_Park_Sisters.ogg) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
