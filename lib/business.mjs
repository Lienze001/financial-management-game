import {landRelease,openDistrict,municipalTick,citySize} from './municipal.mjs';
import {advanceEconomy,credit,creditTerms,recordDeal,initial} from './economy.mjs';
import {marketIndex,marketQuote,operatingTime,MONTH,finishedProperty} from './property-market.mjs';
import {lotAt} from './city-sites.mjs';
import {canDevelop} from './development.mjs';
import {isCareer} from './calendar.mjs';
import {financialReport} from './financial-reporting.mjs';
import {fundingReview} from './funding-review.mjs';
import {cashEvent} from './debrief.mjs';
import {memberForKey} from './team-play.mjs';
import {money,payLoan} from './institutions.mjs';
const check=(ok,msg='交易状态已改变 / Trade changed')=>{if(!ok)throw Error(msg)};
const firm=(r,id)=>r.teams.find(t=>t.id===id);
const available=t=>t&&!t.bankrupt;
const valid=n=>Number.isFinite(n)&&n===money(n)&&n>=.01&&n<=1000000;
const asset=(r,o)=>o.asset?r.institutions.equipment.find(e=>e.id===o.asset):r.properties.find(d=>d.site===o.site);
const stamp=r=>operatingTime(r);
function cash(r,t,n,type,site){
    t.cash=money(t.cash+n);cashEvent(r,t,n,type,{project:site});
}
function charge(r,t,n,type,site){
    check(valid(n)&&t.cash>=n,'可用现金不足或金额无效 / Check cash and amount');
    cash(r,t,-n,type,site);
}
function profit(t,n){t.profit=money(t.profit+n)}
function notice(r,t,text){
    t.notices=[{at:stamp(r),text},...(t.notices||[])].slice(0,20);
}
function deposit(r,t,value){
    t.auctionDeposit=money((t.auctionDeposit||0)+value);
    cash(r,t,-value,value>0?'bid_deposit':'bid_return');
}
function withdraw(r,o){
    if(o.bidder)deposit(r,firm(r,o.bidder),-o.price);
    const d=asset(r,o);
    if(d){delete d.offer;d.revision++;}
    r.exchange=r.exchange.filter(x=>x!==o);
}
function offer(r,t,d,price,auction,forced=false,equipment=false){
    const id=crypto.randomUUID();
    const o={id,owner:t.id,price,auction,forced,until:stamp(r)+(auction?48:180),
        ...(equipment?{asset:d.id,kind:d.kind,condition:d.condition}:{site:d.site,plan:d.plan,status:d.status})};
    (r.exchange??=[]).push(o);d.offer=id;d.revision++;
}
function distribute(r,t){
    for(const l of r.institutions.bank.loans.filter(l=>l.company===t.id).sort((a,b)=>Number(!!b.site)-Number(!!a.site)))
        if(t.cash>0)payLoan(r,t,l,t.cash);
    for(const l of r.notes||[])if(l.active&&l.to===t.id&&t.cash>0)repay(r,l,Math.min(l.balance,t.cash));
    if(!r.exchange?.some(o=>o.owner===t.id)&&!r.properties?.some(d=>d.company===t.id&&d.status==='contracting')){
        for(const l of r.notes||[])if(l.active&&l.to===t.id){
            const lender=firm(r,l.from);
            lender.notesReceivable=money(lender.notesReceivable-l.balance);
            profit(lender,-l.balance);t.debt=money(t.debt-l.balance);profit(t,l.balance);
            l.active=false;l.closed=true;
            notice(r,lender,'坏账 / Write-off −'+l.balance);
        }
    }
}
function transfer(r,o,buyer){
    const seller=firm(r,o.owner),d=asset(r,o);
    check(d&&d.offer===o.id&&buyer.id!==seller.id&&available(buyer));
    if(o.bidder){
        buyer.auctionDeposit=money(buyer.auctionDeposit-o.price);delete o.bidder;
    }else charge(r,buyer,o.price,'asset_purchase',o.site);
    cash(r,seller,o.price,'asset_sale',o.site);
    profit(seller,o.price-d.book);
    if(o.asset){
        seller.disposalGain=money((seller.disposalGain||0)+o.price-d.book);
        Object.assign(d,{owner:buyer.id,book:o.price,basis:o.price,age:0,project:null,price:null,depreciated:0,lien:null});
    }else{
        recordDeal(r,d,o.price);
        seller.propertyCost=money((seller.propertyCost||0)+d.book);
        seller.revenue=money(seller.revenue+o.price);
        delete d.hq;delete d.lien;
        Object.assign(d,{company:buyer.id,book:o.price,land:d.status==='parcel'?o.price:money(o.price*Math.min(1,d.land/d.book)),maintenancePaid:0,collected:0,departures:0});
        if(o.forced&&finishedProperty(d)){d.nextMaintenance=r.time+MONTH;if(d.status==='leased')d.nextRent=r.time+MONTH;}
    }
    withdraw(r,o);
    for(const t of [buyer,seller])notice(r,t,(o.site||o.kind)+' · '+o.price+' · '+seller.name+' → '+buyer.name);
    if(seller.bankrupt)distribute(r,seller);
}
export function liquidate(r,t){
    if(!canDevelop(r)||!r.institutions||t.liquidating)return;
    t.liquidating=true;
    for(const o of [...(r.exchange||[])]){
        if(o.owner===t.id)withdraw(r,o);
        else if(o.bidder===t.id){deposit(r,t,-o.price);delete o.bidder;}
    }
    for(const d of r.properties||[]){
        if(d.company!==t.id||d.status==='sold')continue;
        if(d.status==='listed')d.status='ready';
        if(d.status==='halted'){d.status='parcel';delete d.plan;delete d.catalogId;}
        if(d.status==='tender'){
            const p=r.projects.find(p=>p.id===d.project);
            if(p){p.state='unsold';p.cancelled=true;}
            cash(r,t,d.escrow||0,'estate_refund');d.escrow=0;d.status='parcel';delete d.plan;
        }
        if(['ready','leased','parcel'].includes(d.status))offer(r,t,d,Math.max(1,money(d.book*.55)),true,true);
    }
    for(const e of r.institutions.equipment)if(e.owner===t.id){
        e.price=null;e.project=null;offer(r,t,e,Math.max(1,money(e.book*.5)),true,true,true);
    }
    for(const b of t.branches||[])cash(r,t,b.capital,'branch_return');
    t.branches=[];
    distribute(r,t);
}
function mortgageQuote(r,t,d,index){
    if(!['ready','leased'].includes(d.status)||d.offer||d.lien||credit(t)==='D'||r.duration-r.time<60)return;
    const appraisal=marketQuote(lotAt(d.site),d.plan,index).sale;
    const terms=creditTerms(r,t);
    const limit=money(Math.min(appraisal*Math.min(.6,.5*terms.scale),r.institutions.bank.cash));
    return {limit,appraisal,rate:Math.max(.03,money(.08+terms.adjust)),term:Math.min(360,r.duration-r.time)};
}
function repay(r,l,amount){
    const lender=firm(r,l.from),t=firm(r,l.to);
    check(l.active&&valid(amount)&&amount<=l.balance);
    charge(r,t,amount,'peer_repay');cash(r,lender,amount,'peer_payment');
    t.debt=money(t.debt-amount);lender.notesReceivable=money(lender.notesReceivable-amount);
    l.balance=money(l.balance-amount);
    if(!l.charged)l.fee=money(l.balance*.03);
    if(!l.balance){l.active=false;l.closed=true;}
}
export function businessAction(r,t,a,log,key,now){
    check(canDevelop(r)&&available(t));
    const n=a.amount, peer=firm(r,a.target);
    const d=(r.properties||[]).find(d=>d.site===a.site&&d.company===t.id&&d.status!=='sold');
    const o=r.exchange?.find(x=>x.id===a.id),l=r.notes?.find(x=>x.id===a.id);
    if(a.type==='biz_chat'){
        const member=memberForKey(t,key),text=typeof a.text==='string'?a.text.trim():'';
        check(!r.solo&&text.length>0&&text.length<=180&&now-(member.lastChat||0)>=1500,'请稍后发送，限 180 字 / Wait or shorten message');
        const channel=a.private?t:r;
        channel.messages=[{at:stamp(r),firm:t.name,member:member===t?t.memberName:member.name,text},...(channel.messages||[])].slice(0,50);
        member.lastChat=now;
    }else if(a.type==='biz_identity'){
        check(typeof a.logo==='string'&&/^[\p{L}\p{N}]{1,3}$/u.test(a.logo)&&Number.isInteger(a.color)&&a.color>=0&&a.color<=4);
        t.brand={logo:a.logo,color:a.color};
        for(const x of r.properties)if(x.company===t.id&&x.hq)x.hq=t.brand;
    }else if(a.type==='biz_hq'){
        check(d&&d.plan==='hq'&&d.status==='ready'&&!d.offer&&!d.lien&&d.revision===a.revision);
        for(const x of r.properties)if(x.company===t.id)delete x.hq;
        d.hq=t.brand||{logo:t.name.slice(0,2),color:0};d.revision++;
    }else if(a.type==='biz_expand'){
        const q=landRelease(r);
        check(isCareer(r)&&q&&a.revision===q.rings&&n===q.price);
        charge(r,t,n,'district');
        openDistrict(r,q,t);
        log(r,t.name+' · 整片购地 / District acquired ×25 · '+q.sites[0]+' – '+q.sites.at(-1));
    }else if(a.type==='biz_branch'||a.type==='biz_close'){
        const branch=t.branches?.find(b=>b.city===a.city);
        check(r.career&&a.city!==r.code&&valid(n));
        if(a.type==='biz_close'){
            check(branch&&branch.capital===n);
            cash(r,t,n,'branch_return');t.branches=t.branches.filter(b=>b!==branch);
        }else{
            check(r.destinations?.some(b=>b.code===a.city)&&n>=20&&(branch?.capital||0)+n<=500);
            charge(r,t,n,'branch_fund');
            if(branch)branch.capital=money(branch.capital+n);
            else (t.branches??=[]).push({city:a.city,capital:n,opened:stamp(r),net:0});
        }
    }else if(a.type==='biz_mortgage'){
        check(d&&d.revision===a.revision);
        const quote=mortgageQuote(r,t,d,marketIndex(r)),bank=r.institutions.bank;
        check(quote&&valid(n)&&n>=5&&n<=quote.limit&&a.rate===quote.rate,'抵押报价已变 / Check mortgage offer');
        const id='loan'+bank.next++;
        bank.loans.push({id,kind:'mortgage',company:t.id,site:d.site,principal:n,original:n,interest:0,rate:quote.rate,
            appraisal:quote.appraisal,issued:r.time,due:r.time+quote.term,status:'current'});
        bank.cash=money(bank.cash-n);t.debt=money(t.debt+n);cash(r,t,n,'bank_loan',d.site);d.lien=id;d.revision++;
    }else{
        check(!r.solo,'请在联机城市交易 / Online cities only');
        if(a.type==='biz_offer'){
            check(d&&['parcel','ready','leased'].includes(d.status)&&!d.offer&&!d.lien&&a.revision===d.revision&&valid(n));
            offer(r,t,d,n,!!a.auction);
        }else if(a.type==='biz_withdraw'){
            check(o&&o.owner===t.id&&!o.bidder&&!o.forced);withdraw(r,o);
        }else if(a.type==='biz_buy'){
            check(o&&o.owner!==t.id&&o.bidder!==t.id&&valid(n)&&n===(o.bidder?money(o.price+1):o.price)&&o.until>stamp(r));
            if(!o.auction)transfer(r,o,t);
            else{
                check(t.cash>=n,'可用现金不足 / Insufficient cash');
                if(o.bidder)deposit(r,firm(r,o.bidder),-o.price);
                deposit(r,t,n);o.price=n;o.bidder=t.id;
            }
        }else if(a.type==='biz_lend'){
            check(available(peer)&&!peer.bot&&peer!==t&&valid(n)&&n>=5&&n<=t.cash&&n<=500&&
                !r.notes?.some(x=>!x.closed&&x.from===t.id&&x.to===peer.id));
            (r.notes??=[]).push({id:crypto.randomUUID(),from:t.id,to:peer.id,amount:n,until:stamp(r)+48,active:false});
        }else if(a.type==='biz_accept'){
            check(l&&!l.closed&&!l.active&&l.to===t.id&&l.amount===n&&stamp(r)<l.until&&available(firm(r,l.from)));
            const lender=firm(r,l.from);
            charge(r,lender,n,'peer_lend');cash(r,t,n,'peer_draw');
            lender.notesReceivable=money((lender.notesReceivable||0)+n);
            t.debt=money(t.debt+n);Object.assign(l,{active:true,balance:n,due:stamp(r)+180,fee:money(n*.03)});
            notice(r,lender,t.name+' · '+n+' · 借款到账 / Loan drawn');
        }else if(a.type==='biz_cancel'){
            check(l&&!l.active&&[l.from,l.to].includes(t.id));l.closed=true;
        }else if(a.type==='biz_repay'){
            check(l&&l.to===t.id);repay(r,l,n);
        }else check(false);
    }
}
export function businessTick(r,log){
    if(!canDevelop(r))return;
    const at=stamp(r);
    for(const t of r.teams)if(t.bankrupt&&t.liquidating&&r.properties?.some(d=>d.company===t.id&&!d.offer&&['ready','parcel'].includes(d.status))){
        for(const d of r.properties.filter(d=>d.company===t.id&&!d.offer&&['ready','parcel'].includes(d.status)))
            offer(r,t,d,Math.max(1,money(d.book*.55)),true,true);
    }
    if(isCareer(r)){advanceEconomy(r);municipalTick(r,log);}
    for(const o of [...(r.exchange||[])])if(at>=o.until){
        if(o.bidder)transfer(r,o,firm(r,o.bidder));
        else if(o.forced){o.price=Math.max(1,money(o.price*.9));o.until=at+48;}
        else withdraw(r,o);
    }
    for(const l of r.notes||[]){
        if(l.closed||!l.active||l.due>at)continue;
        const t=firm(r,l.to),lender=firm(r,l.from);
        if(!l.charged){
            t.debt=money(t.debt+l.fee);profit(t,-l.fee);
            l.balance=money(l.balance+l.fee);lender.notesReceivable=money(lender.notesReceivable+l.fee);
            profit(lender,l.fee);l.charged=true;
        }
        if(t.cash>0)repay(r,l,Math.min(t.cash,l.balance));
        if(l.active&&!l.defaulted&&at>=l.due+30){l.defaulted=true;t.peerDefaults=(t.peerDefaults||0)+1;}
    }
    if(r.notes)r.notes=r.notes.filter(l=>!l.closed&&(l.active||at<l.until));
    if(at%MONTH)return;
    for(const t of r.teams.filter(available)){
        for(const b of t.branches||[]){
            const dest=r.destinations?.find(d=>d.code===b.city);
            if(!dest)continue;
            const income=money(b.capital*dest.yield*Math.min(1,(at-b.opened)/MONTH)/100);
            cash(r,t,income,'branch_net');profit(t,income);b.net=money(b.net+income);b.opened=at;
        }
        const equity=financialReport(r,t).balance?.equity;
        for(const goal of [1000,10000])if(equity>=goal&&!t.milestones?.includes(goal)){
            (t.milestones??=[]).push(goal);notice(r,t,'净资产 / Equity '+goal);log(r,t.name+' · '+goal+' 万美元 / USD 10k');
        }
    }
}
export function archive(r){
    if(!isCareer(r))return;
    for(const t of r.teams.filter(available)){
        const f=financialReport(r,t);if(!f.available)continue;
        t.annual=[{year:r.solo?.year||r.round,revenue:t.revenue,profit:f.income.pretaxProfit??t.profit,cash:t.cash,
            equity:f.balance.equity,debt:f.balance.totalLiabilities,grade:credit(t)},...(t.annual||[])].slice(0,50);
    }
}
export function board(r){
    return r.teams.filter(available).map(t=>({id:t.id,name:t.name,brand:t.brand,bot:!!t.bot,grade:credit(t),
        equity:financialReport(r,t).balance?.equity??t.cash-t.debt})).sort((a,b)=>b.equity-a.equity);
}
export function businessView(r,t){
    let index;
    return {at:stamp(r),grade:credit(t),rings:citySize(r),release:isCareer(r)?landRelease(r):null,board:board(r),months:r.marketMonths||[],
        economy:r.economy||initial,forecast:fundingReview(r,t,null),messages:r.messages||[],exchange:r.exchange||[],
        notes:(r.notes||[]).filter(l=>!l.closed&&[l.from,l.to].includes(t.id)),
        mortgages:r.institutions?(r.properties||[]).filter(d=>d.company===t.id&&['leased','ready'].includes(d.status))
            .map(d=>({site:d.site,revision:d.revision,...mortgageQuote(r,t,d,index??=marketIndex(r))})).filter(q=>q.limit>=5):[]};
}
