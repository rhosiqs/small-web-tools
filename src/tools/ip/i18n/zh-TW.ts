import type { Mirror } from '@/i18n/mirror';
import type en from './en';

const zh: Mirror<typeof en> = {
  address: 'IP 位址',
  placeholder: '留空即查詢你自己的 IP',
  lookUp: '查詢',
  invalid: '這不是有效的 IPv4 或 IPv6 位址。',
  consentText:
    '你輸入的位址會送到我們的伺服器，由它詢問第三方定位服務商 ip.sb（無法使用時改用 ipwho.is）。不會傳送其他資料，也不會儲存。',
  allow: '允許並查詢',
  consented: '位址會送到我們的伺服器與第三方定位服務商（ip.sb、ipwho.is），不會儲存。',
  ownNote: '查詢你自己的位址時，由我們的伺服器依 Cloudflare 的連線資料回答，不經第三方。',
  recent: '最近：',
  rows: {
    ip: 'IP 位址',
    type: '類型',
    city: '城市',
    region: '地區與國家',
    isp: '網路業者（ISP）',
    asn: '網路編號（ASN）',
    timezone: '時區',
    coordinates: '座標',
  },
  typeValue: 'IPv{{version}} · {{range}}',
  ranges: {
    public: '公開',
    private: '私人網路',
    loopback: '本機回送',
    linkLocal: '鏈路本地',
    multicast: '多播',
    broadcast: '廣播',
    carrierGradeNat: '電信級 NAT',
    reserved: '保留位址',
    unspecified: '未指定',
    uniqueLocal: '私人網路（唯一本地）',
    other: '特殊用途',
  },
  reservedNote: '這個位址不在公開網路上，因此沒有位置資料。',
  timeNow: '{{zone}} · 現在 {{time}}',
  copyRow: '複製{{name}}',
  showMap: '在這裡顯示地圖',
  openMap: '在 OpenStreetMap 開啟',
  mapNote: '地圖圖磚來自 OpenStreetMap，所以只在你要求時才載入。',
  mapTitle: '{{place}}附近的地圖',
  approximate: '位置只是大概，通常只精確到城市或網路業者。',
  noLocation: '查不到這個位址的位置。',
  empty: '結果會顯示在這裡。',
};

export default zh;
