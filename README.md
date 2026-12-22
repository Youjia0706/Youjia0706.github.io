# J03Y's blog · youjia0706.github.io

一座海邊的 3D 方塊小島，每篇文章是島上的一個地方。往下捲，刺蝟會帶路。

## 發一篇新文章

在 `_posts/` 加一個檔案，檔名是 `年-月-日-網址用的名字.md`，例如 `2026-12-25-Docker.md`：

```md
---
title: Docker 常用指令
description: 列表上顯示的一句話
tags: [tools]
---

內文用 Markdown 寫。
```

推上去之後，GitHub Pages 會自己產生網頁，一兩分鐘就看得到，電腦上不用裝任何東西。
在 GitHub 網站上按 Add file 直接寫也可以。

- 圖片放 `img/`，文章裡寫 `![說明](/img/檔名.png)`。
- 新文章會自動出現在首頁的「全部文章」。
- **不要再跑 `hexo deploy`**，它會把整個網站蓋回舊的樣子。

## 改內容

| 想改什麼 | 改哪裡 |
| --- | --- |
| 島上每一站的文字、獎項 | `index.html` |
| 完整的學經歷 | `about.md` |
| 網站名稱、信箱 | `_config.yml` |
| 島上的建築 | `assets/js/island/world.js` |
| 鏡頭停在哪裡、刺蝟怎麼走 | `assets/js/island/places.js` |
| 天空和燈光的顏色 | `assets/js/sky.js` |
| 沒有 3D 時每一站的圖 | `img/places/` |

新增獎項：在 `index.html` 的 `<ol class="awards">` 加一行，再把 `world.js` 的 `AWARD_COUNT` 加一。

標題是像素字型，只包含用得到的字。新標題裡有字變成別的字型，照 `tools/subset-font.py` 開頭的說明重跑一次就好，不跑也能正常看。

## 在自己電腦上預覽

```sh
gem install jekyll -v 3.10.0
gem install jekyll-redirect-from kramdown-parser-gfm
jekyll serve
```

再打開 <http://localhost:4000/>。

| 網址參數 | 作用 |
| --- | --- |
| `?hour=18&season=autumn` | 直接看某個時間和季節 |
| `?fx=off` | 關掉 3D，每一站改放圖片 |
| `?webgl` | 強制用 WebGL 2 |

## 其他

- 天色跟著台灣的時間走，晚上會點燈；右上角的時鐘可以自己調。
- 瀏覽器沒有 WebGPU 會改用 WebGL 2；系統開了「減少動態效果」或 3D 開不起來，就改放圖片。
- 舊的 `/archives/`、`/categories/`、`/tags/` 網址會轉到首頁，文章網址不變。

## 授權

- 文章：[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)。
- 3D 小島改自[小赤的後花園](https://github.com/chyhhwen/chyhhwen.github.io)。
- three.js：MIT License（`assets/vendor/three/LICENSE`）。
- [俐方體 11 號 Cubic 11](https://github.com/ACh-K/Cubic-11)：SIL Open Font License 1.1（`assets/fonts/Cubic-11-OFL.txt`）。
