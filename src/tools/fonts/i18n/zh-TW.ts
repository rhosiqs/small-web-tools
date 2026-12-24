import type { Mirror } from '@/i18n/mirror';
import type en from './en';

const zh: Mirror<typeof en> = {
  address: '網站網址',
  placeholder: '網站網址，例如 stripe.com',
  scan: '掃描字型',
  scanning: '掃描中…',
  needAddress: '請先輸入網站網址，例如 example.com。',
  invalid: '請輸入公開的網站網址，例如 example.com。',
  limits:
    '我們的伺服器會向你輸入的第三方網站讀取公開的 HTML 與 CSS（上限 4 MB、30 個樣式表）。預覽和下載由瀏覽器直接連到字型主機，主機拒絕預覽時改經我們的伺服器。',
  try: '試試：',
  consentText:
    '你輸入的網址會送到我們的伺服器，由它向該第三方網站讀取公開的 HTML 與 CSS，對方看到的是我們的伺服器，不是你。之後預覽會由你的瀏覽器直接向字型主機載入字型，對方會看到你的 IP 位址；若主機拒絕，改由我們的伺服器代抓該字型檔，對方看到的是我們的伺服器。你下載的檔案也直接來自字型主機。不會儲存任何資料。',
  allow: '允許並掃描',
  summary: '{{host}} 上有 {{families}}',
  familyCount_one: '{{count}} 個字族',
  familyCount_other: '{{count}} 個字族',
  fileCount_one: '{{count}} 個字型檔',
  fileCount_other: '{{count}} 個字型檔',
  splitCount_one: '依字元分割成 {{count}} 個檔案',
  splitCount_other: '依字元分割成 {{count}} 個檔案',
  filesOf: '{{family}} 的檔案',
  inPreview: '預覽使用',
  download: '下載',
  downloadFile: '下載 {{name}}',
  previewText: '預覽文字',
  copyCss: '複製 CSS',
  roles: { headings: '標題', body: '內文', code: '程式碼' },
  variable: '可變字型',
  selfHosted: '自架',
  inline: '內嵌在 CSS',
  variableRange: '可變字重 {{range}}',
  similar: '相似的免費字型',
  previewBlocked: '無法載入這個字型來預覽',
  previewMissing: '這個字型不含其中部分字元，改以系統字型顯示',
  none: '找不到網頁字型。這個頁面可能使用系統字型，或在開啟後才用程式載入字型。',
  truncated: '已達大小上限，可能有字型沒被找到。',
  footnote:
    '以上取自網站的 CSS。宣告了字型不代表每頁都有使用，開啟後才由程式載入的字型也可能被漏掉。預覽時，你的瀏覽器會直接向字型主機載入字型，主機拒絕時改經我們的伺服器。',
  errors: {
    blocked: '不允許這個網址（私人網路與非標準連接埠會被擋下）。',
    'not-found': '無法讀取這個頁面。',
    'too-large': '頁面超過 1 MB。',
    'bad-request': '請輸入公開的網站網址，例如 example.com。',
  },
};

export default zh;
