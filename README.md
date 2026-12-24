# 淡水實景 GTA 3D Online（v2 寫實 3D 開放世界版）

以 **真實淡水 OSM 1,212 條道路、2,311 棟分區 3D 建築與地形海拔** 打造的高畫質 GTA 風格 3D 開放世界多人連線遊戲，全面採用 **15 款真實世界 `.glb` 實車模型** 與 **Mixamo 骨骼動畫人物**，並支援即時切換 **Google Maps Platform 3D Maps 衛星實景定位**。

## 重大重構亮點

- **真正 GTA 街頭低視角 ＋ 清晰 3D 實體建築遮擋與光影**
  - 拋棄近看模糊的空拍貼地方式，改以高精度 PBR 台灣柏油路面（雙黃線、白色車道線、紅線路肩）搭配 2,311+ 棟台灣街景 3D 建築（紅磚騎樓、二丁掛磁磚公寓、淡海新市鎮大樓、淡水老街霓虹招牌）、路燈、行道樹、**175 公尺單塔斜張淡江大橋** 與 **淡水情人橋**。
  - 支援 **淡水夕陽 / 晴朗午後 / 淡水夜景 (`T`)** 三段天色、即時太陽投影陰影與真實車輛頭燈光束。
  - 支援 **GTA 追尾 / 低角貼地 / 第一人稱車頭 / 高空俯瞰 (`C`)** 四種視角。
- **15 款 100% 真實 `.glb` 世界實車（零方塊拼湊）**
  - 超跑／性能跑車：Ferrari 458 Italia、Lamborghini Aventador SVJ、Porsche 911 GT3、Nissan GT-R、BMW M4 Competition、Toyota AE86 Trueno
  - 台灣街頭實車：Toyota Corolla 台灣小黃計程車（TAXI 55688 頂燈）、警政攔截巡邏車（紅藍爆閃 LED 警燈＋警笛）、Toyota Corolla Cross、Honda CR-V、Mercedes-Benz G-Class AMG、Toyota Hilux 4x4 皮卡、Mazda Titan 3.5T 台灣貨車
  - 真實重機：Honda CB750 經典街車、Suzuki GSX-R 750 仿賽重機
- **完整 GTA 玩法細節**
  - **41 處真實台灣懸臂式紅綠燈（附綠底行穿線）**：全房同步燈號，NPC 車流依紅燈自動停車、綠燈起步。
  - **徒步戰鬥與車輛破壞物理**：按 `F` 下車步行或搶奪任意 NPC 車輛；徒步支援 `1~4` 切換 **拳擊 / 9mm 手槍 / M4A1 步槍 / RPG-7 火箭筒**，炸毀車輛會產生火焰爆炸與炸飛殘骸！
  - **3 種淡水街頭任務 (`N`)**：淡水極速街頭賽、淡水小黃特急接送、四星通緝大逃亡。
  - **Google Maps Platform 3D Maps 實景對照 (`V`)**：隨時開啟即時 Google 3D 衛星實景俯瞰目前所在淡水經緯度。
  - **免後端即時多人連線 (`P`)**：EMQX / HiveMQ WSS ＋ `BroadcastChannel`，同步實車、烤漆、警笛、爆炸、聊天與傳送找好友。
