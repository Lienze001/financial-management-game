# Financial model

The game reports money in units of USD 10,000. Each financial year has 720 steps. A step is an hour in a running career, including time offline, or a second in short rounds. This model describes a game. Real credit, accounting and surety rules differ.

## Reports and budgets

Opening cash is contributed capital. Revenue and direct costs are recognized on completion. Paid construction costs remain WIP until completion or termination. Completed receivables use the same installment-by-installment cent allocation as joint-venture cash receipts. Advances, accrued operating costs, loans, loan interest and surety recourse are liabilities. Equipment net book value is a noncurrent asset. Equity is opening capital plus reported pretax profit, independently calculated; no balancing plug is used.

Operating budgets lock on the first award. Bid estimates lock separately for each partner. Financial reports include current/quick ratios, working capital, pretax ROA/ROE/ROS, debt/equity, cash ledger and a cost-to-cost revenue comparison. Forecast gains on unfinished work do not count toward the score; forecast losses do. Career players can check a 30-day cash forecast against scheduled receipts, operating costs and debt service. A cash low point can occur well before year-end. The company retains up to 50 annual reports. Income tax and real-world insolvency proceedings are outside the model.

## Property and city economics

Once per game month, work in progress, sales, vacancies and market shocks influence jobs, inflation, migration, city finances and interest rates. The property history covers the last 36 months. The city ranks active firms by equity.

An estimate for a vacant site adds the proposed building and expected completions of the same type in its district to local supply. Sale ROI divides projected gross profit by land plus construction costs. Annualized rental IRR assumes an upfront outlay, the construction delay, 12 monthly net rents and a final sale at the projected value. The estimate excludes financing. Break-even occupancy covers maintenance alone. Actual rents and sale prices can change.

In the player exchange, a fixed-price offer lasts 180 steps. Auctions last 48. The leading bidder deposits the full bid. A higher bid releases the previous deposit and the winner pays from the deposit at settlement.

## Bank

The bank starts with 600 units of cash. Actual lending reduces that cash; fees, interest and repayments replenish it. Deposit interest is paid from the same cash pool; accrued deposit interest reserves reduce lending availability. Borrowed money and project advances do not earn deposit interest.

Working-capital and equipment applications require positive equity, no prior bank or intercompany default, acceptable risk and at least 120 steps remaining. Leverage, liquidity, incidents and backlog affect risk. Equipment financing covers at most 65% of purchase price. A standard exposure limit starts at 120 units before credit adjustments and outstanding principal. The credit freeze scenario can halve that base.

In careers, company grades and city interest rates affect loan pricing. Grades also change credit limits. D-rated firms lose access to public tenders. C and CCC ratings restrict bids on public projects with base values of 60 or more. Eligible completed or leased properties can secure mortgages up to 60% of appraisal, subject to the credit grade and bank cash. A mortgage requires at least 60 steps remaining.

Bank interest accrues each step. A loan matures within 360 steps. The bank then collects available cash above a 10-unit operating cushion. After 30 overdue steps the bank can liquidate pledged equipment for 40% of condition-adjusted replacement value or foreclose on a property for 65% of the original appraisal. Proceeds pay down the loan. Outstanding debt remains on the books.

A company can offer another player company a loan. The offer expires after 48 steps. Acceptance transfers the funds and starts a 180-step term. A one-time 3% charge applies to the balance still outstanding at maturity. Full early repayment avoids this charge. An unpaid balance 30 steps after maturity counts as a default.

## Equipment

Each city saves its own inventory draw. Every 60 steps, the dealer retains up to six units less than 120 steps old, then replenishes to a randomized target of 10–16 plus one per company beyond three, capped at six extra. Each refill covers all three equipment families and includes new and used machines. Price varies with model, condition and the dealer draw. Player-owned machines and player listings survive restocking.

Standard excavators, cranes and processing plants have replacement values of 48, 64 and 40. Compact and heavy versions multiply those by 0.75 and 1.30. In careers, the best available machine is assigned at the start of a job. A standard machine adds 24% speed on matching jobs and 8% on other jobs, scaled by condition. Compact and heavy models multiply the benefit by 0.8 and 1.25. At or below 20% condition a unit adds no speed.

Short rounds use a separate speed rule. Excavators, cranes and processing plants add 12%, 16% and 10% times condition, capped at 18% per project. Purchases capitalize cost. Straight-line depreciation runs over two years with a 20% residual value. Use reduces condition and incurs maintenance at 6% of replacement value per full year of use. Maintenance is an operating expense.

Player asking prices must be 50–120% of condition-adjusted replacement value. The dealer buys at 45%, preventing buy-and-immediately-sell profit. Busy or pledged equipment cannot be listed or sold. Sales transfer ownership and record proceeds less carrying value as disposal gain/loss. Every transaction revalidates funds, ownership, listing status, lien and revision. The room database commits buyer, seller and bank changes in one optimistic compare-and-swap transaction. Request IDs suppress duplicate retries; stale asset revisions prevent repeated resale.

## Surety

Public work automatically requires underwriting at award. Each partner is reviewed separately for its share. The bond exposure is 30% of contract share. Outstanding exposure is limited by company equity and by the surety's 600-unit initial capital plus premiums and recoveries. Backlog, crew capacity, leverage, cash and incidents affect risk and premium. Negative equity, excessive risk, unpaid recourse or insufficient premium cash cause rejection. Funding checks reserve the premium before assessing start cash and full-cycle funding.

Premium = exposure × (1.5% + risk index × 8%). A bond does not add contractor cash and is not a loan. Completion releases exposure. If work terminates, compensation paid to the owner is the lesser of bond exposure and 25% of remaining estimated costs plus 5% of contract share. The same amount is expensed and owed by the contractor as recourse. Claims are recorded once. An active company can repay recourse; exited-company liabilities remain frozen for review.

## Compatibility and limitations

Existing full-mode saved rooms keep their earlier financing rules; institutions are enabled only in new rooms. Older records without opening capital do not receive fabricated historical reports. Unsupported room modes are rejected at the public API.

The simulation cannot prevent colluding players from deliberately transferring economic value through permitted prices. It does prevent the server from creating money through repeated asset sales, free borrowing or duplicate requests. Bond claims use a disclosed formula rather than litigation or a replacement-contractor process.
