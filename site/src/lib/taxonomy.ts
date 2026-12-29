export type CategoryId =
  | 'network'
  | 'runtime'
  | 'web_oss'
  | 'app_cms'
  | 'os_virt'
  | 'client_other';

export const CATEGORY_LABELS: Record<CategoryId, string> = {
  network: 'ネットワーク・機器',
  runtime: '言語・ランタイム',
  web_oss: 'Web・基盤OSS',
  app_cms: 'CMS・業務アプリ',
  os_virt: 'OS・仮想化',
  client_other: 'クライアント・その他',
};

export const CATEGORY_ORDER: CategoryId[] = [
  'network',
  'runtime',
  'web_oss',
  'app_cms',
  'os_virt',
  'client_other',
];

type TaxonomyRule = {
  category: CategoryId;
  match: RegExp;
  aliases: string[];
};

const TAXONOMY_RULES: TaxonomyRule[] = [
  { category: 'network', match: /cisco|broadworks|expressway|ios\s*xe|\basa\b|ftd/i, aliases: ['シスコ', 'cisco', 'ルータ', 'vpn'] },
  { category: 'network', match: /check\s*point|checkpoint|quantum|gaia/i, aliases: ['チェックポイント', 'check point', 'checkpoint', 'gaia', 'ファイアウォール'] },
  { category: 'network', match: /sonicwall|sonicos/i, aliases: ['ソニックウォール', 'sonicwall', 'vpn', 'sslvpn'] },
  { category: 'network', match: /barracuda/i, aliases: ['バラクーダ', 'barracuda', 'メールゲートウェイ', 'esg'] },
  { category: 'network', match: /fortinet|fortios|fortigate|palo\s*alto|pan-os|ivanti|citrix|netscaler|juniper|junos|f5|big-ip/i, aliases: ['ファイアウォール', 'vpn', 'ネットワーク機器'] },
  { category: 'network', match: /elecom|wrc-|tp-link|deco/i, aliases: ['エレコム', 'elecom', 'tp-link', '無線lan', 'ルータ', 'wi-fi'] },
  { category: 'network', match: /softbank|air\s*terminal/i, aliases: ['ソフトバンク', 'softbank', 'airターミナル', 'ルータ'] },
  { category: 'network', match: /ruijie|danfoss|塚本無線|wtw-|mitel|micollab|zoraxy|zyxel|zywall|wlx\d+|symetrix/i, aliases: ['ruijie', 'ルータ', 'ネットワーク機器', 'iot'] },
  { category: 'network', match: /synology|qnap|buffalo|yamaha|allied|\baterm\b/i, aliases: ['nas', 'synology', 'dsm', 'ルータ', 'シノロジー'] },

  { category: 'runtime', match: /\bphp\b|php-fpm/i, aliases: ['php', 'php-fpm', 'ピーエイチピー', 'ランタイム'] },
  { category: 'runtime', match: /java|openjdk|jdk/i, aliases: ['java', 'openjdk', 'oracle java', 'jdk', 'ジャバ'] },
  { category: 'runtime', match: /litellm|berriai/i, aliases: ['litellm', 'berriai', 'python', 'llmプロキシ'] },
  { category: 'runtime', match: /python|node\.?js|next\.?js|go\s+standard\s+library|ruby|rails|golang|\bgo\b|\.net|spring|laravel|symfony|react\s*router|vite|teams\s+sdk|websocket-driver|curl_cffi|brotli|net::server/i, aliases: ['ランタイム', 'フレームワーク', 'ライブラリ'] },

  { category: 'web_oss', match: /openssh/i, aliases: ['openssh', 'ssh', 'sshd', 'alpine', 'musl'] },
  { category: 'web_oss', match: /\bbind\b|isc\s*bind/i, aliases: ['bind', 'isc bind', 'dns', 'named'] },
  { category: 'web_oss', match: /apache\s*(?:roller|axis|http|tomcat|struts)|httpd|nginx|haproxy|envoy|openssl|curl|sudo|samba|rejetto|hfs/i, aliases: ['apache', 'アパッチ', 'webサーバ', 'ミドルウェア'] },
  { category: 'web_oss', match: /puppet|freeswitch|unrealircd|gpustack|postgresql|psqlodbc|mysql|mariadb|redis|valkey|mongodb|kubernetes|docker|containerd|argo\s*cd|grafana|kibana|elastic|opensearch|geoserver|red\s*hat\s*directory|ping\s*identity|opensaml|openwave|monai|hinemos|azure\s*api\s*management/i, aliases: ['oss', 'インフラ', 'サーバ'] },

  { category: 'os_virt', match: /vmware|vcenter|esxi|broadcom|xen\s*orchestra|saltstack/i, aliases: ['vmware', 'broadcom', 'vcenter', 'ブイセンター', '仮想化'] },
  { category: 'os_virt', match: /ubuntu|debian|red\s*hat|rhel|almalinux|rocky|alpine|windows\s*server|microsoft\s+windows\b|\blinux\b/i, aliases: ['os', 'linux', 'サーバos'] },

  { category: 'app_cms', match: /wordpress|backwpup/i, aliases: ['wordpress', 'ワードプレス', 'wp', 'cms'] },
  { category: 'app_cms', match: /pleasanter|implem/i, aliases: ['プリザンター', 'pleasanter', 'インプリム', 'ローコード'] },
  { category: 'app_cms', match: /tellus|fuji\s*electric|hakko/i, aliases: ['富士電機', '発紘電機', 'tellus', 'scada', '制御'] },
  { category: 'app_cms', match: /redcap|aspera|gitlab|jenkins|teamcity|jira|confluence|drupal|typo3|movable\s*type|ec-cube|cybozu|garoon|kintone|growi|zabbix|redmine|adobe\s*commerce|experience\s+manager|coldfusion|sap\s*netweaver|exchange\s*server|sharepoint|servicenow|liferay|filemaker|onlyoffice|groupsession|veeam|easyflow|vt\s+studio|kv\s+studio|weborca|jp1|acronis|n-able|optimizely/i, aliases: ['業務アプリ', 'cms', 'エンタープライズ'] },

  { category: 'client_other', match: /chrome|chromium|firefox|edge|safari/i, aliases: ['クローム', 'chrome', 'chromium', 'google', 'ブラウザ'] },
  { category: 'client_other', match: /imperial\s*palaces|宮内庁|android|ios|macos|microsoft\s*365|office|acrobat|zoom|winscp|tera\s*term|7-zip/i, aliases: ['クライアント', 'アプリ', 'モバイル', '宮内庁'] },
];

export function classifyCategory(product: string, title = ''): { id: CategoryId; label: string } {
  const target = `${product} ${title}`;
  for (const rule of TAXONOMY_RULES) {
    if (rule.match.test(target)) {
      return { id: rule.category, label: CATEGORY_LABELS[rule.category] };
    }
  }
  return { id: 'client_other', label: CATEGORY_LABELS.client_other };
}

export function searchAliasesFor(
  product: string,
  title = '',
  distributions?: { provider?: string; release?: string; package?: string }[],
): string {
  const target = `${product} ${title}`;
  const tokens = new Set<string>();
  for (const rule of TAXONOMY_RULES) {
    if (rule.match.test(target)) {
      tokens.add(CATEGORY_LABELS[rule.category]);
      for (const alias of rule.aliases) tokens.add(alias);
    }
  }
  for (const dist of distributions ?? []) {
    if (dist.provider) tokens.add(dist.provider);
    if (dist.package) tokens.add(dist.package);
  }
  return [...tokens].join(' ');
}
