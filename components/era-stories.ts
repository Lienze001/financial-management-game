
type Copy = [string,string];
type Event = { scene:Copy; pay:Copy; pass:Copy };
type Story = { title:Copy; summary:Copy; events:Event[]; after:Copy };

export const stories: Record<string, Story> = {
    '1973': {
        title:['油价风暴','The oil shock'],
        summary:['沥青、燃油一起涨价。刚发布的公路项目，还值得投吗？','Fuel and asphalt prices take off. Is the new road contract worth bidding on?'],
        events:[
            {
                scene:['清晨六点，拌合站来电。昨天的报价单已经作废，老供应商愿意收一笔锁价费，替你留出一年的原料。','At 6 a.m. the asphalt plant calls. Yesterday’s quote is void. Your supplier will hold a year of stock for a fee.'],
                pay:['签长约，新标基础成本涨 4%','Lock in supply. New base costs rise 4%'],
                pass:['随行就市，新标基础成本涨 18%','Buy on demand. New base costs rise 18%']
            },
            {
                scene:['油罐车排到了街口。车队只剩三个固定配送名额，今晚之前要给答复。','Tankers line the street. The hauler has three delivery slots left and needs an answer tonight.'],
                pay:['预订车队，保住原定工期','Reserve the fleet and keep delivery dates'],
                pass:['临时叫车，后续新标工期加 30 秒','Use spot freight. Add 30s to new contracts']
            }
        ],
        after:['车队驶上新铺的路面。下一季的报价单里，燃油已经单列一栏。','Trucks roll over fresh asphalt. Next season’s bids carry a separate fuel allowance.']
    },
    '2008': {
        title:['信贷寒冬','The credit freeze'],
        summary:['开发商延付工程款，银行压缩额度。工地还能撑多久？','Developers pay late and banks cut credit lines. How long can the crews keep working?'],
        events:[
            {
                scene:['周一早上，开发商通知你延后支付所有新合同的工程款。银行也要收回部分额度，客户经理只给你半天时间决定是否续约。','On Monday the developer defers payments on all new contracts. Your banker gives you until noon to renew your line of credit.'],
                pay:['保住原授信额度和利率','Keep normal loan limits and rates'],
                pass:['接受紧缩，新营运授信上限减半，新贷利率加 8 个百分点','Accept half the working credit ceiling and 8 percentage points more on new loans']
            },
            {
                scene:['售楼处关了灯。业主提出给下半年的项目设监管账户，先收一笔手续费。','The sales office goes dark. The owner offers an escrow account for upcoming projects, with an upfront fee.'],
                pay:['设监管账户，新标额外等待缩至 10 秒','Use escrow. New payments slip by only 10s'],
                pass:['继续赊账，新标仍延付 55 秒','Extend credit. Keep the 55s delay']
            }
        ],
        after:['银行终于接起电话。你摊开下一季的合同，先看付款日，再看总价。','The bank finally calls back. On next season’s contracts you check payment dates before the price.']
    },
    '2020': {
        title:['断供之城','A city on hold'],
        summary:['医院急需改造，材料却卡在途中。你愿意为确定的交期付多少钱？','A hospital needs a retrofit, but supplies are stuck in transit. What is a firm delivery date worth?'],
        events:[
            {
                scene:['急诊中心的扩建图纸到了，仓库却只剩两天的库存。一家本地厂商愿意改线生产，但要你先分担开机费。','The emergency department sends its plans. You have two days of stock left. A local factory will retool if you share the setup bill.'],
                pay:['改用本地供应，新标工期延长 10%','Source locally. New projects take 10% longer'],
                pass:['等待到货，新标工期延长 45%','Wait for deliveries. New projects take 45% longer']
            },
            {
                scene:['现场验收被推迟。项目经理建议给接下来的工地装远程验收设备，让业主在办公室签字。','Site inspections are postponed. Your project manager wants remote sign-off equipment on the next jobs.'],
                pay:['装远程设备，按合同收款','Set up remote sign-off. Keep payment dates'],
                pass:['排队验收，后续新标回款延后 45 秒','Queue for inspections. Delay new payments by 45s']
            }
        ],
        after:['工地的围挡拆了。留下来的供应商和工人，成了下一份合同的底气。','The site fences come down. The suppliers and workers who stayed are ready for the next contract.']
    }
};
