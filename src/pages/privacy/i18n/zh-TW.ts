import type { Mirror } from '@/i18n/mirror';
import type en from './en';

const zh: Mirror<typeof en> = {
  title: '隱私權',
  updated: '更新於 {{date}}',
  summary: {
    local: '你的檔案和文字都留在瀏覽器裡',
    localNote: '工具都在你的裝置上執行。你開啟或輸入的內容都不會上傳，只有下表中會先詢問的步驟例外。',
    none: '沒有帳號、廣告、分析或 Cookie',
    noneNote: '不追蹤也不統計造訪，不出售也不分享任何資料。',
    server: '三個工具會使用我們的伺服器與第三方',
    serverNote: '必須由你逐一允許。伺服器會把請求轉給下表的第三方，不保留收到的任何內容。',
  },
  flows: {
    title: '資料何時會離開你的瀏覽器',
    feature: '功能',
    sent: '傳送的內容',
    to: '接收者',
    without: '不使用時',
    label: '{{name}}：',
    rows: {
      rates: {
        feature: '匯率換算：即時匯率',
        sent: '一個取得今日匯率的請求。不會傳送你的金額和幣別。',
        to: '我們的伺服器，它向 ExchangeRate-API（open.er-api.com）取得美元匯率。',
        without: '自行輸入匯率，換算可離線使用。',
      },
      ip: {
        feature: 'IP 查詢：你輸入的位址',
        sent: '你輸入的 IP 位址。',
        to: '我們的伺服器，它向 ip.sb 查詢（無法使用時改用 ipwho.is）。',
        without: '只檢查位址格式。',
      },
      ipOwn: {
        feature: 'IP 查詢：你自己的位址',
        sent: '除了請求本身之外沒有其他內容。',
        to: '我們的伺服器，它讀取 Cloudflare 附加在每個請求上的大略位置，不詢問其他服務。',
        without: '不進行查詢。',
      },
      map: {
        feature: 'IP 查詢：地圖',
        sent: '顯示的座標，以及每個網路請求都會帶有的 IP 位址。',
        to: 'OpenStreetMap，只在你按下「在這裡顯示地圖」之後。',
        without: '座標以文字顯示。',
      },
      fonts: {
        feature: '字型擷取',
        sent: '你輸入的網址。',
        to: '我們的伺服器，它向該第三方網站讀取公開的 HTML 和 CSS。對方網站看到的是我們的伺服器，不是你。掃描時不會下載字型檔。',
        without: '不讀取任何內容。',
      },
      fontPreview: {
        feature: '字型擷取：預覽與下載',
        sent: '找到的字型的下載請求，帶有你的 IP 位址。',
        to: '提供這些字型的主機。繪製預覽和下載檔案時，都由你的瀏覽器直接載入。',
        without: '沒有預覽和下載，字型清單與 CSS 照常可用。',
      },
      fontFile: {
        feature: '字型擷取：被拒絕的預覽',
        sent: '字型主機拒絕你的瀏覽器時，那個字型檔的網址。',
        to: '我們的伺服器，由它向字型主機抓取那一個檔案再傳回給你。對方看到的是我們的伺服器，不是你。',
        without: '該字型只列出，不顯示預覽。',
      },
      images: {
        feature: 'Markdown 與 HTML、Mermaid：外部圖片',
        sent: '每張圖片的請求，帶有你的 IP 位址。',
        to: '這些圖片的主機，只在你於該工具勾選「載入外部圖片」之後。',
        without: 'Markdown 以預留框顯示；Mermaid 會略過圖片，或不畫出該圖表。',
      },
      hosting: {
        feature: '每次造訪',
        sent: '一般請求資料：IP 位址、瀏覽器和網頁網址。',
        to: 'Cloudflare，負責託管網站，並依 IP 位址短暫計數請求以限制伺服器工具的使用量。我們沒有開啟任何記錄或分析。',
        without: '—',
      },
    },
  },
  links: {
    title: '你自行開啟的連結',
    body: '部分結果會連到其他網站：照片和 IP 位置連到 OpenStreetMap，相似字型連到 Google Fonts，掃描到的文字可用 DuckDuckGo 搜尋，原始碼和歷次版本在 GitHub，頁尾也有維護者的個人網站。只有在你開啟連結時，這些網站才會知道你的造訪。',
  },
  storage: {
    title: '儲存在這個瀏覽器的資料',
    body: '部分設定會存在這個瀏覽器的本機儲存空間，方便下次使用。這些資料不會離開你的裝置，也不會放進 Cookie。',
    items: {
      prefs: '語言和主題',
      tools: '收藏的工具',
      permissions: '你選擇記住的伺服器權限',
      work: '工具設定和部分最後輸入的內容，例如 Markdown 和 Mermaid 文字、最後的顏色、匯率換算的金額和匯率、最近的 IP 查詢，以及資料夾分析的略過規則',
    },
    never: '從不儲存：你的檔案、產生或檢查的密碼、Wi-Fi 密碼，以及從檔案讀出的中繼資料。',
    count_one: '這個瀏覽器目前存有 {{count, number}} 項資料。',
    count_other: '這個瀏覽器目前存有 {{count, number}} 項資料。',
    clear: '清除所有儲存的資料',
    cleared: '這個網站在此儲存的資料已全部清除。',
  },
  permissions: {
    title: '伺服器權限',
    allowed: '已允許',
    asks: '使用前詢問',
    turnOff: '關閉',
  },
  contact: {
    title: '聯絡',
    body: '有問題或隱私疑慮，請寫信到 <mail>{{email}}</mail>，或在 <github>GitHub</github> 開 issue。頁首日期為最近一次變更，先前的版本都保存在 GitHub 上的專案記錄中。',
  },
};

export default zh;
