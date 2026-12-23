import type { Mirror } from '@/i18n/mirror';
import type en from './en';

const zh: Mirror<typeof en> = {
  title: '使用條款',
  updated: '更新於 {{date}}',
  note: '以白話撰寫的條款，由 AI 協助起草，未經律師審閱。',
  licence: {
    title: 'MIT 授權條款：原始碼可以怎麼用',
    may: '你可以',
    mayBody: '使用、複製、修改、發布和販售，包括商業用途，不必事先詢問或付費。',
    must: '你必須',
    mustBody: '在每一份副本或主要部分中保留著作權聲明和授權條款全文。',
    noWarranty: '不提供保證',
    noWarrantyBody: '原始碼依「現狀」提供，作者不為使用後的結果負責。',
    binding: '以上只是摘要，以英文授權條款全文為準。',
    text: '授權條款全文',
  },
  sections: {
    service: {
      title: '服務內容',
      body: 'Small Web Tools 是由 Rhosiqs 營運的免費瀏覽器工具集。沒有帳號、沒有訂閱，也不保證隨時可用。工具可能隨時變更、受限或移除。使用本網站即表示你接受這些條款。',
    },
    warranty: {
      title: '不提供保證',
      body: '本網站及其產生的一切內容均依「現狀」提供，不附帶任何形式的保證，包括適用於特定用途。結果可能有誤，重要的內容請先自行確認再使用。',
    },
    yours: {
      title: '你的責任',
      body: '你須對使用工具處理的檔案和文字負責，並確認你有權使用它們。請勿將本網站用於任何違法用途，也不要試圖干擾網站或規避使用次數限制。',
    },
    thirdParty: {
      title: '其他服務',
      body: '少數功能需要外部服務，各服務及其收到的內容列在<privacy>隱私權</privacy>頁面。這些服務有各自的條款。',
    },
    liability: {
      title: '責任限制',
      body: '在法律允許的最大範圍內，營運者對於使用或無法使用本網站，或依賴其結果所造成的任何損失或損害（包括資料或利潤損失）概不負責。',
    },
    license: {
      title: '原始碼與授權',
      body: '原始碼公開在 GitHub，以 <license>MIT 授權條款</license>釋出，全文列在本頁最後。內含的第三方函式庫和字型保留<others>各自的授權</others>。你放進工具的內容和用工具做出的成果都屬於你。',
    },
    changes: {
      title: '條款變更',
      body: '這些條款可能會更新。頁首日期為最近一次變更，變更後繼續使用即表示你接受新條款。中英文版本如有不同，以英文版為準。',
    },
    contact: {
      title: '聯絡',
      body: '請寫信到 <mail>{{email}}</mail>。安全性問題請以電子郵件通報，不要公開開 issue。',
    },
  },
};

export default zh;
