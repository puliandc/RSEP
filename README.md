# 《画中诡事录》 (Records of Strange Events in the Painting)
你被困入一幅名为《万妖图》的古画之中，唯有依靠毕生道行，通过骰子运筹帷幄，突破十二重画境，封印妖皇方能破画而出。

## 本地开发

网页版和微信小游戏共用 `js/` 与 `assets/`。在仓库根目录用 `pnpm install --frozen-lockfile` 安装开发依赖。

- 网页版用 `npm run dev` 启动，打开 [本地游戏](http://127.0.0.1:8766/)。`npm run build` 会把网页文件生成到 `dist/`。
- 微信小游戏从 `game.js` 启动。首次使用时运行 `npm run configure:wechat -- <小游戏AppID>`，将占位符连同尖括号替换为自己的 AppID。用微信开发者工具导入仓库根目录，选择「小游戏」并编译。
- `npm run test:run` 运行单元和集成测试。`node tests/verification_test.mjs` 检查基础回合流程。

公共配置保存在 `project.config.example.json`。配置命令会按模板重写本机的 `project.config.json`，不会上传项目。`project.config.json` 和 `project.private.config.json` 均由本机保管。

## 微信手动检查

编译后应出现标题画面。选择职业，拖动骰子到属性槽，确认落点与手指位置一致。进入关卡后检查地砖、障碍和出口，切到后台再返回，确认没有残留的拖拽状态，静音设置保持不变。
