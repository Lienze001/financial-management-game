import { timeUnit } from '../lib/calendar.mjs';
import { ActionControl } from './company-access';
import { localize } from '../lib/i18n.mjs';
import { INFORMATION_MONTHLY_FEE } from '../lib/information-support.mjs';
export default function InformationSupport({ state, language, act, busy }: any) {
    const t = state.me;
    if (!t || state.modules?.news === false)
        return null;
    const c = (z: string, e: string) => localize(language !== 'zh' ? e : z, language), enabled = !!t.informationSupport;
    return <section className="panel"><h2>{c('信息支持', 'Information support')}</h2><p>{c('雇佣后，项目中显示当前专业新闻对成本、推进速度及回款等待的汇总影响。公共新闻对所有公司开放。', 'Hire support to see each project’s combined news impact on costs, progress speed and payment delays. Public news remains available to everyone.')}</p><p>{c('月费：', 'Monthly fee: ')}{localize(INFORMATION_MONTHLY_FEE, language)}{c(' 万美元 / 游戏月。每局12个月；本局每月', ' × USD 10,000 / game month. Each round spans 12 months; one month here is ')}{localize(state.duration / 12, language)}{timeUnit(state)}{c('。按实际雇佣时长计费，每月结算；解雇、游戏退出或结束时结清。暂停和准备不计费。', ' long. Prorated by trading time and settled monthly, on cancellation, game exit or round end. No charges during pauses or preparation.')}</p><p>{c('状态：', 'Status: ')}{localize(enabled ? c('已雇佣', 'Active') : c('未雇佣', 'Inactive'), language)} · {c('已付 / 待结算：', 'Paid / accrued: ')}{localize(Number(t.informationPaid || 0).toFixed(2), language)} / {localize(Number(t.informationAccrued || 0).toFixed(2), language)}</p><ActionControl disabled={busy || t.bankrupt || !['running', 'paused'].includes(state.phase) || (!enabled && t.cash < INFORMATION_MONTHLY_FEE)} onClick={() => act('information_support', { enabled: !enabled })} tag="button" actionType="information_support">{localize(enabled ? c('解雇信息支持', 'Dismiss support') : c('雇佣信息支持', 'Hire support'), language)}</ActionControl></section>;
}
