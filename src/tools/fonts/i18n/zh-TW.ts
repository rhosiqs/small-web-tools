import type { Mirror } from '@/i18n/mirror';
import type en from './en';

const zh: Mirror<typeof en> = {
  address: '網站網址',
  placeholder: '網站網址，例如 stripe.com',
  scan: '掃描字型',
  scanning: '掃描中…',
  invalid: '請輸入公開的網站網址，例如 example.com。',
  limits:
    '我們的伺服器會向你輸入的第三方網站讀取公開的 HTML 與 CSS（上限 2 MB、20 個樣式表）。預覽時由你的瀏覽器向字型主機載入字型。',
  try: '試試：',
  consentText:
    '你輸入的網址會送到我們的伺服器，由它向該第三方網站讀取公開的 HTML 與 CSS，對方看到的是我們的伺服器，不是你。之後預覽會由你的瀏覽器直接向字型主機載入字型，對方會看到你的 IP 位址。不會儲存任何資料。',
  allow: '允許並掃描',
  summary: '{{host}} 上有 {{families}}、{{files}}',
  familyCount_one: '{{count}} 個字族',
  familyCount_other: '{{count}} 個字族',
  fileCount_one: '{{count}} 個字型檔',
  fileCount_other: '{{count}} 個字型檔',
  previewText: '預覽文字',
  defaultSample: '小工具，大幫助 Small tools 123',
  copyCss: '複製 CSS',
  roles: { headings: '標題', body: '內文', code: '程式碼' },
  variable: '可變字型',
  selfHosted: '自架',
  inline: '內嵌在 CSS',
  formatLine: '{{format}} · {{files}}',
  variableRange: '可變字重 {{range}}',
  similar: '相似的免費字型',
  previewBlocked: '字型主機不允許預覽',
  none: '找不到網頁字型。這個頁面可能使用系統字型，或在開啟後才用程式載入字型。',
  truncated: '已達大小上限，可能有字型沒被找到。',
  footnote:
    '以上取自網站的 CSS。宣告了字型不代表每頁都有使用，開啟後才由程式載入的字型也可能被漏掉。預覽時，你的瀏覽器會直接向該網站的主機載入字型。',
  errors: {
    blocked: '不允許這個網址（私人網路與非標準連接埠會被擋下）。',
    'not-found': '無法讀取這個頁面。',
    'too-large': '頁面超過 1 MB。',
    'bad-request': '請輸入公開的網站網址，例如 example.com。',
  },
};

export default zh;
