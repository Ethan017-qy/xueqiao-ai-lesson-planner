#!/bin/bash
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null; then
 echo '请先安装 Node.js 22 或更新版本。'
 read -r -p '按回车退出…'
 exit 1
fi
if [ ! -f .env ]; then
 cp .env.example .env
 chmod 600 .env
 echo '已创建 .env，请填写 API_KEY 后重新启动。'
 open -e .env
 read -r -p '按回车退出…'
 exit 0
fi
node --env-file-if-exists=.env server.js
read -r -p '按回车退出…'
