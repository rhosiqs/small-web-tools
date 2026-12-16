import type { Mirror } from '@/i18n/mirror';
import type en from './en';

const zh: Mirror<typeof en> = {
  from: '從',
  to: '換成',
  amount: '金額',
  fromCurrency: '原始貨幣',
  toCurrency: '目標貨幣',
  converted: '換算結果',
  swap: '對調貨幣',
  rate: '匯率',
  rateField: '匯率：1 {{from}} 等於多少 {{to}}',
  inverse: '1 {{to}} = {{value}} {{from}}',
  yourRate: '自訂匯率',
  liveRate: '今日匯率 · {{time}}',
  invalidAmount: '請輸入數字，例如 1,250.50',
  invalidRate: '請輸入大於零的匯率。',
  liveTitle: '取得今日匯率',
  liveText:
    '不連網也能用你輸入的匯率。若要自動填入，會由我們的伺服器向第三方 ExchangeRate-API 取得今日匯率，你的金額不會離開這台裝置。',
  allowFetch: '允許並取得',
  usingLive: '正在使用今日匯率',
  usingLiveText: '經我們的伺服器取自 ExchangeRate-API，並快取一小時。修改匯率即可改用自己的數字。',
  backToLive: '改回今日匯率',
  stopLive: '停用即時匯率',
  rememberChoice: '記住這個工具的選擇',
  source: '匯率來源：{{name}}',
  updated: '更新於 {{time}}',
  quick: '常用金額',
  pair: '{{from}} → {{to}}',
};

export default zh;
