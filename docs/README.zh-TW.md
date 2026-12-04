<h1 align="center">SaveScreen</h1>
<p align="center"><strong>把留言寫在酒館門上。解鎖 Mac，推門進屋。</strong></p>
<p align="center">
  <a href="../README.md">English</a> ·
  <a href="#快速開始">快速開始</a> ·
  <a href="#旅人酒館">桌布圖集</a> ·
  <a href="guide.md">維護與開發指南</a>
</p>

![刻著 SaveScreen 的木牌沿木紋分開，雙扇門打開後露出酒館大廳](media/arrival.webp)

<p align="center"><sub>旅人酒館 &nbsp; / &nbsp; CINEMATIC FADE &nbsp; / &nbsp; 大廳</sub></p>

SaveScreen 是一套 macOS 留言螢幕保護程式。從選單列寫一句話，所有螢幕都會更新。你可以在酒館木牌和極簡終端機之間切換。加裝選單列程式後，解鎖時可以直接推門回到工作視窗，也可以先走進不同的酒館房間。

## 一則留言，兩種畫面

| Dragon · 酒館大門 | Terminal · 終端機 |
| :--- | :--- |
| ![酒館大門上的手寫留言](media/dragon.jpg) | ![終端機裡的同一句留言](media/terminal.jpg) |
| 長留言會先縮小字體，再加高木牌。解鎖時，木牌沿著不規則的木縫分開，隨門扇向兩側打開。 | 薄荷綠文字逐字浮現，打完後只剩游標閃爍。解鎖時，整行字收成一道細光。 |

## 快速開始

準備 **Node.js 22、npm 與 Python 3.10 以上版本**。可以先在瀏覽器試用，不必先修改系統設定。

```sh
git clone https://github.com/Sunny091/Mac-Savescreen.git
cd Mac-Savescreen
npm ci
npm run build
python3 server.py
```

1. 保持伺服器執行，分別開啟[螢幕保護程式](http://127.0.0.1:8765/)和[留言編輯器](http://127.0.0.1:8765/control)。
2. 輸入文字或切換風格。編輯器會自動儲存，已開啟的畫面約兩秒內就會更新。
3. 要讓 Mac 閒置時自動顯示，請安裝 [WebViewScreenSaver](https://github.com/liquidx/webviewscreensaver/releases)，在「系統設定」選用它，並把網址設為 `http://127.0.0.1:8765/`。每個螢幕都使用這個網址。

**也可以直接修改文字檔。** 第一次啟動時，伺服器會從[範例](../public/message.example.txt)建立 `public/message.txt`。使用 UTF-8 儲存即可，兩種模式都支援換行，不必重新建置。

```sh
./switch_version.sh terminal
./switch_version.sh dragon
./switch_version.sh status
```

> **從 [v3](https://github.com/Sunny091/Mac-Savescreen/tree/v3-travelers-inn) 升級？** 更新前請先把 `public/message.txt` 備份到專案外。舊版曾追蹤這個檔案，新版改為本機保存。更新後放回留言，重新建置並重啟伺服器。

## 旅人酒館

<p align="center">
  <a href="../wallpapers/travelers-inn/01-left-hearth.png"><img width="9.7%" src="media/01-left-hearth.jpg" alt="壁爐"></a>
  <a href="../wallpapers/travelers-inn/02-center-taproom.png"><img width="30.6%" src="media/02-center-taproom.jpg" alt="大廳"></a>
  <a href="../wallpapers/travelers-inn/03-right-gallery.png"><img width="30.6%" src="media/03-right-gallery.jpg" alt="迴廊"></a>
  <a href="../wallpapers/travelers-inn/04-ipad-guestroom.png"><img width="24.7%" src="media/04-ipad-guestroom.jpg" alt="客房"></a>
</p>

<p align="center"><sub>01 &nbsp; 壁爐 &nbsp; / &nbsp; 02 &nbsp; 大廳 &nbsp; / &nbsp; 03 &nbsp; 迴廊 &nbsp; / &nbsp; 04 &nbsp; 客房</sub></p>

點圖可開啟原尺寸 PNG。左側壁爐為 **1440 × 2560** 直式桌布，大廳與迴廊為 **2560 × 1440** 橫式桌布，iPad 客房則是 **2388 × 1668**。單螢幕也可以只選一間。

**動態火光：** 螢幕保護程式和解鎖轉場中的壁燈會搖曳。選單列程式執行時，四張室內桌布的蠟燭與壁爐也會動，附近的木頭和石牆會跟著明暗變化。系統開啟「減少動態效果」時，火光會暫停。

macOS 密碼輸入畫面使用靜態門牌。想在離開時保留動態火光，可以設定[熱點啟動螢幕保護程式](https://support.apple.com/zh-tw/guide/mac-help/mchl4b68853d/mac)，並將[啟動後需要密碼](https://support.apple.com/zh-tw/guide/mac-help/mchlp2270/mac)設為「立即」。

### 加裝選單列與解鎖動畫

準備 Swift 6 和 macOS SDK，在另一個終端機視窗進入專案目錄，執行：

```sh
bash macos/install-menu.sh
```

<p align="center">
  <img width="48%" src="media/dragon-editor.png" alt="酒館留言編輯器">
  <img width="48%" src="media/terminal-editor.png" alt="終端機留言編輯器">
</p>

1. 在「系統設定」為各螢幕指定[酒館桌布](../wallpapers/travelers-inn/)中的原始檔案。請保留檔名與位置。
2. 點一下選單列的 SaveScreen，選擇 **Dragon**，開啟 **Unlock**，調整秒數（1 至 3 秒），按播放鍵預覽。
3. 右鍵點選圖示，在 **Door Reveal** 選擇 **Live Desktop**（支援時預設開啟），每扇門就會直接露出該螢幕上的視窗。要重現上方示範，請改選 **Tavern Interior**，並將 **Lock Transition** 設為 **Cinematic Fade**。
4. 想讓鎖定畫面顯示酒館大門，請開啟 **Tavern Lock Background**。若以 Sidecar 延伸到 iPad，也可以開啟 **iPad Guest Room**。

安裝程式只會讓選單列程式在登入時啟動。請保留專案位置，並另外維持 Python 伺服器執行。

> **鎖定時會顯示什麼？** 身分驗證仍由 macOS 負責。Dragon 模式可以把大門設為系統桌布，在桌面圖示下方顯示室內。Live Desktop 利用透明視窗呈現解鎖當下的桌面，不會擷取或儲存鎖定前的畫面。留言可能出現在鎖定畫面，也會留在本機桌布快取，請勿填寫敏感資訊。

## 常見問題

- **按預覽有動畫，解鎖時卻沒有：** 確認已開啟 Unlock。若系統開啟「減少動態效果」，需要另外勾選 **Play with Reduce Motion** 才會自動播放。
- **只有部分螢幕開門：** 請為每台要參與的螢幕指定原始房間桌布，並確認使用延伸顯示。macOS 的鎖定縮放和轉場時間仍可能因設備而異。
- **想還原桌布：** 保持 iPad 連線，依序關閉 **iPad Guest Room**、**Tavern Lock Background**，再正常結束程式。要完全移除登入項目，請參考[移除步驟](guide.md#removal)。

[開發、測試與疑難排解](guide.md) · [美術設計紀錄](../wallpapers/travelers-inn-prompts.md) · [原始版本](https://github.com/Sunny091/Mac-Savescreen/tree/v3-travelers-inn)
