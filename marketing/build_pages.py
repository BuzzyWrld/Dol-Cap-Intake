#!/usr/bin/env python3
"""Builds the DOL program pages (one per loan type and per green state) plus the /loans hub.

Run from the repo root:  python3 marketing/build_pages.py
It writes <slug>.html at the repo root (GitHub Pages serves /<slug>) and rewrites sitemap.xml.
Copy rules: no rates, leverage only as "up to", investor and business purpose only,
no em or en dashes, real estate only. Edit the data below, then rerun.
"""
import html
import json
import os
import re

SITE = "https://intake.dolcapsolutions.com"
UPDATED = "2026-12-15"
UPDATED_TEXT = "December 2026"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

ORG = {
    "@type": "FinancialService",
    "@id": "https://dolcapsolutions.com/#org",
    "name": "DOL Capital Solutions",
    "legalName": "De Osu Levychin LLC",
    "url": "https://dolcapsolutions.com",
    "email": "contact@dolcapsolutions.com",
    "logo": SITE + "/icon-512.png",
    "description": "Real estate loan placement for investors and brokers. DOL Capital Solutions matches business purpose real estate loans with its lending partners.",
    "areaServed": "US",
}

DISCLAIMER = (
    "DOL Capital Solutions (De Osu Levychin LLC) is a loan placement advisor, not a lender, and does not issue "
    "commitments to lend. Loans are made by our lending partners under their own guidelines and approval. "
    "Programs on this page are business purpose loans for non owner occupied investment property only and are "
    "not consumer mortgages. Leverage, terms and availability vary by lending partner, property, borrower "
    "experience and credit, and can change without notice. Not available in every state."
)

LOANS = [
    {
        "slug": "fix-and-flip-loans",
        "code": "fix_flip",
        "name": "Fix and Flip Loans",
        "short": "Fix and flip",
        "title": "Fix and Flip Loans for Real Estate Investors | DOL Capital Solutions",
        "desc": "Fix and flip financing for investors: up to 90% of purchase and up to 100% of rehab through our lending partners. Send your deal, hear back within one business day.",
        "h1": "Fix and Flip Loans, <em>Matched Fast.</em>",
        "answer": "A fix and flip loan is short term financing that covers the purchase of an investment property and its renovation, then gets repaid when you sell. Through our lending partners, investors can get up to 90% of the purchase price and up to 100% of the rehab budget, sized against the after repair value.",
        "glance": [("Up to 90%", "of purchase price"), ("Up to 100%", "of rehab budget"), ("Up to 75%", "of after repair value"), ("6 to 24 mo", "interest only terms")],
        "fit": [
            ("First flip or fiftieth", "Leverage climbs with your track record. Newer investors can still qualify with a solid plan and reserves."),
            ("Rehab in draws", "Lenders fund the renovation in draws as work is completed and inspected."),
            ("LLC or corporation", "Most lending partners close in an entity you control."),
        ],
        "look": [
            "Purchase price, rehab budget and after repair value (ARV)",
            "Your flips or rentals in the last 3 years",
            "Credit score (most programs start around 650)",
            "Cash for down payment, closing costs and reserves",
            "Scope of work and exit plan (sell or refinance)",
        ],
        "faq": [
            ("How much can I borrow on a fix and flip?", "Through our lending partners, up to 90% of the purchase price and up to 100% of the rehab budget, usually capped at about 75% of the after repair value. Your exact leverage depends on experience, credit and the property."),
            ("Do I need flipping experience?", "No, but experience moves leverage. First time investors often get lower leverage or need more cash in the deal. Investors with several completed flips get the best terms."),
            ("How fast can a fix and flip loan close?", "Many lending partners can close in a few weeks once the appraisal, title and documents are in. You hear back from us within one business day of sending the deal."),
            ("Can I live in the property?", "No. These are business purpose loans for investment property only. If you are buying a home to live in, use our home loan check instead."),
            ("Do you lend directly?", "No. DOL Capital Solutions places your deal with the lending partner whose box fits it. The lender underwrites, approves and funds the loan."),
            ("What does it cost to send a deal?", "Nothing. Sending a deal for review is free and does not run your credit."),
        ],
    },
    {
        "slug": "bridge-loans",
        "code": "bridge",
        "name": "Bridge Loans",
        "short": "Bridge",
        "title": "Real Estate Bridge Loans for Investors | DOL Capital Solutions",
        "desc": "Short term bridge loans for investment and commercial property: up to 80% of value through our lending partners. Send your scenario, hear back within one business day.",
        "h1": "Bridge Loans, <em>When Timing Matters.</em>",
        "answer": "A bridge loan is short term financing for investment property that carries you from today to a sale, a refinance or a stabilized rent roll. Through our lending partners, bridge loans go up to 80% of value on residential investment and commercial property, with interest only terms of 6 to 36 months.",
        "glance": [("Up to 80%", "of value or cost"), ("6 to 36 mo", "interest only terms"), ("1 to 4 units", "plus multifamily and commercial"), ("Purchase or refi", "including cash out")],
        "fit": [
            ("Close before the bank can", "Buy at auction, beat a deadline or take out a maturing loan."),
            ("Light value add", "Lease up, cosmetic work or repositioning before long term debt."),
            ("Cash out on equity", "Pull equity from a free and clear property to fund the next deal."),
        ],
        "look": [
            "As is value and purchase price or payoff",
            "Exit plan: sale, refinance or lease up, with a timeline",
            "Credit score and liquidity",
            "Track record with similar properties",
            "Current rent roll for income property",
        ],
        "faq": [
            ("What is a bridge loan in real estate?", "A short term, usually interest only loan secured by investment property. It bridges the gap until you sell, refinance into long term debt or finish a lease up."),
            ("How much can a bridge loan cover?", "Through our lending partners, up to 80% of value or cost, depending on the property type, your experience and the exit plan."),
            ("How long are bridge loan terms?", "Most run 6 to 36 months, often with extension options."),
            ("Can I use a bridge loan on a commercial property?", "Yes. Lending partners cover 1 to 4 unit rentals, multifamily, mixed use and many commercial property types."),
            ("Can I use a bridge loan on my own home?", "No. These loans are for business purpose and investment property only."),
            ("Will sending a deal hit my credit?", "No. Sending a scenario is free and does not pull credit."),
        ],
    },
    {
        "slug": "dscr-loans",
        "code": "dscr",
        "name": "DSCR Loans",
        "short": "DSCR",
        "title": "DSCR Loans for Rental Property Investors | DOL Capital Solutions",
        "desc": "DSCR rental loans that qualify on the property's rent, not your tax returns. Up to 80% of value through our lending partners. Long term and investor only.",
        "h1": "DSCR Loans, <em>Qualified on Rent.</em>",
        "answer": "A DSCR loan is a long term rental property loan that qualifies on the property's rent instead of your personal income. Lenders compare monthly rent to the monthly payment (the debt service coverage ratio). Through our lending partners, DSCR loans go up to 80% of value on purchases, with 30 year terms available.",
        "glance": [("Up to 80%", "of value on purchase"), ("No tax returns", "qualifies on rent"), ("30 years", "terms available"), ("1 to 4 units", "plus small multifamily")],
        "fit": [
            ("Self employed investors", "No W-2s or personal tax returns needed to qualify."),
            ("Growing portfolios", "No cap on the number of financed rentals with most lending partners."),
            ("Refi out of a bridge", "Move a finished flip or BRRRR into long term debt."),
        ],
        "look": [
            "Monthly rent (lease or market rent from the appraisal)",
            "DSCR: rent divided by principal, interest, taxes, insurance and HOA",
            "Credit score (most programs start around 650)",
            "Reserves after closing",
            "Property type and condition",
        ],
        "faq": [
            ("What does DSCR stand for?", "Debt service coverage ratio. It is the monthly rent divided by the monthly payment including taxes, insurance and HOA. A ratio of 1.0 means the rent covers the payment exactly."),
            ("What DSCR do I need?", "Many lending partners look for 1.0 or higher, and some allow below 1.0 with lower leverage. Higher ratios usually get better terms."),
            ("Do DSCR loans need tax returns?", "No. DSCR loans qualify on the property's income, so personal income documents are generally not required."),
            ("How much can I borrow with a DSCR loan?", "Through our lending partners, up to 80% of value on a purchase and somewhat less on cash out refinances."),
            ("Can I use a DSCR loan for a short term rental?", "Many lending partners accept short term rentals using market data or rental history."),
            ("Can I live in the property?", "No. DSCR loans are for investment property only. If you are buying a home to live in, use our home loan check."),
        ],
    },
    {
        "slug": "construction-loans",
        "code": "construction",
        "name": "Construction Loans",
        "short": "Construction",
        "title": "Ground Up Construction Loans for Investors | DOL Capital Solutions",
        "desc": "Ground up construction financing for investors and builders: up to 90% of cost through our lending partners, funded in draws. Send your project for review.",
        "h1": "Construction Loans, <em>Built to Draw.</em>",
        "answer": "A ground up construction loan funds the land and the build of a new investment property, paid out in draws as work is completed. Through our lending partners, investors and builders can get up to 90% of total cost, sized against the finished value, with 12 to 24 month terms.",
        "glance": [("Up to 90%", "of total cost"), ("Up to 75%", "of completed value"), ("12 to 24 mo", "interest only terms"), ("Draws", "as work is inspected")],
        "fit": [
            ("Spec homes and infill", "Single family, townhomes and 2 to 4 unit builds for sale or rent."),
            ("Small multifamily", "Larger projects go to lending partners with construction desks."),
            ("Build to rent", "Pair a construction loan with a DSCR exit once the units are leased."),
        ],
        "look": [
            "Land cost, hard and soft cost budget and completed value",
            "Plans, permits or permit status",
            "Your builds in the last 3 years and your general contractor",
            "Credit score, liquidity and interest reserve",
            "Exit plan: sale or long term refinance",
        ],
        "faq": [
            ("How much can a construction loan cover?", "Through our lending partners, up to 90% of total project cost, capped at about 75% of the completed value. Leverage depends on experience, permits and the market."),
            ("How do construction draws work?", "The lender releases money in stages after an inspector confirms the work. You usually fund the first part of the budget or the land equity up front."),
            ("Do I need permits before applying?", "Not to send the deal. Most lenders need approved plans and permits before the first construction draw."),
            ("Can a first time builder get a construction loan?", "Sometimes, with a strong general contractor and more cash in the deal. Experienced builders get the best leverage."),
            ("Can I build my own home with this loan?", "No. These are business purpose loans for investment and for sale projects only."),
            ("What happens when the build is done?", "You sell, or refinance into a long term loan such as a DSCR loan."),
        ],
    },
    {
        "slug": "foreign-national-loans",
        "code": "",
        "prefill": {"loan_type": "dscr", "notes": "Foreign national borrower"},
        "name": "Foreign National Loans",
        "short": "Foreign national",
        "title": "Foreign National Loans for US Investment Property | DOL Capital Solutions",
        "desc": "US investment property loans for foreign nationals with no US credit or residency needed. Up to 75% of value through our lending partners. Send your deal.",
        "h1": "Foreign National Loans, <em>No US Credit Needed.</em>",
        "answer": "A foreign national loan finances US investment property for buyers who are not US citizens or residents and may have no US credit history. Through our lending partners, foreign nationals can borrow up to 75% of value on purchases, usually qualifying on the property's rent with a passport and a US LLC.",
        "glance": [("Up to 75%", "of value on purchase"), ("No US credit", "required"), ("Passport", "plus visa where needed"), ("US LLC", "ownership accepted")],
        "fit": [
            ("Overseas investors", "Buy US rentals without a US credit file or tax returns."),
            ("Rental income qualifies", "Most programs size the loan on rent, like a DSCR loan."),
            ("Short term financing too", "Bridge and fix and flip options for experienced foreign investors."),
        ],
        "look": [
            "Valid passport, and visa where the lender requires it",
            "Down payment and reserves, often held in a US bank before closing",
            "International credit reference or bank letter",
            "Property rent and type",
            "US LLC or entity documents",
        ],
        "faq": [
            ("Can a foreign national get a mortgage in the US?", "Yes, for investment property. Our lending partners offer loans to non US citizens and non residents with no US credit, using a passport and reserves to qualify."),
            ("How much down payment does a foreign national need?", "Usually at least 25% of the price, because lending partners go up to 75% of value. Some require more for certain countries or property types."),
            ("Do I need a Social Security number or ITIN?", "Many lending partners do not require either for foreign national investment loans. Requirements vary by lender."),
            ("Can I buy through an LLC?", "Yes. Most lending partners prefer or require a US LLC for investment loans."),
            ("Can I use this loan for a vacation home I will live in?", "No. These programs are for investment property only."),
            ("Which countries are eligible?", "Most countries are eligible. Lenders cannot lend to borrowers from US sanctioned countries."),
        ],
    },
]

STATES = [
    {
        "slug": "georgia-investor-loans", "code": "GA", "name": "Georgia",
        "metros": ["Atlanta", "Savannah", "Augusta", "Columbus", "Macon"],
        "angle": "Georgia investors work some of the deepest rental and renovation markets in the Southeast, from metro Atlanta suburbs to Savannah and Augusta.",
        "local": [
            ("Metro Atlanta flips", "Fix and flip and bridge loans for renovations across the Atlanta suburbs."),
            ("Build to rent", "Construction loans with a DSCR exit for new rentals."),
            ("Coastal and secondary metros", "Savannah, Augusta, Columbus and Macon rentals on DSCR loans."),
        ],
        "extra_faq": ("Do you finance Atlanta short term rentals?", "Many of our lending partners accept short term rentals on DSCR loans. Local short term rental rules apply, so check the city's permit rules before you buy."),
    },
    {
        "slug": "texas-investor-loans", "code": "TX", "name": "Texas",
        "metros": ["Houston", "Dallas Fort Worth", "San Antonio", "Austin", "El Paso"],
        "angle": "Texas has four of the largest metros in the country and steady demand for rentals and renovated homes, which makes it a core market for investor lending.",
        "local": [
            ("DFW and Houston flips", "Fix and flip and bridge loans across the big metros."),
            ("San Antonio and Austin rentals", "DSCR loans for single family and 2 to 4 unit rentals."),
            ("Ground up builds", "Construction loans for spec homes and build to rent."),
        ],
        "extra_faq": ("Do Texas homestead rules affect investor loans?", "Texas homestead rules cover the home you live in. Our programs are for non owner occupied investment property, so they work under different rules. Your lender and title company confirm the details."),
    },
    {
        "slug": "tennessee-investor-loans", "code": "TN", "name": "Tennessee",
        "metros": ["Nashville", "Memphis", "Knoxville", "Chattanooga", "Clarksville"],
        "angle": "Tennessee pairs growth markets like Nashville with cash flow markets like Memphis, so investors use both short term renovation loans and long term rental loans here.",
        "local": [
            ("Nashville value add", "Bridge and fix and flip loans for renovation and infill."),
            ("Memphis cash flow", "DSCR loans for single family and small multifamily rentals."),
            ("Knoxville and Chattanooga", "Purchase, refi and construction for growing secondary metros."),
        ],
        "extra_faq": ("Do you finance Memphis rentals?", "Yes. DSCR loans fit Memphis rentals well because they qualify on the rent. Minimum loan sizes vary by lending partner, so lower priced homes may need a specific lender."),
    },
    {
        "slug": "alabama-investor-loans", "code": "AL", "name": "Alabama",
        "metros": ["Birmingham", "Huntsville", "Mobile", "Montgomery", "Tuscaloosa"],
        "angle": "Alabama investors buy at lower price points than most of the Southeast, with steady rental demand in Huntsville, Birmingham and Mobile.",
        "local": [
            ("Huntsville growth", "Construction and bridge loans for new and renovated rentals."),
            ("Birmingham rentals", "DSCR loans for single family and 2 to 4 unit properties."),
            ("Gulf Coast", "Mobile area flips and rentals. Insurance costs are part of the DSCR math."),
        ],
        "extra_faq": ("Is there a minimum loan size in Alabama?", "Minimums vary by lending partner. Many start around $75,000 to $100,000, so send the deal and we match it to a lender whose box fits."),
    },
]


PASS_SRC = """<script>(()=>{const s=(new URLSearchParams(location.search).get('src')||'').toLowerCase().replace(/[^a-z0-9_-]/g,'').slice(0,40);if(!s)return;document.querySelectorAll('a[href^="/?"],a[href^="/home-loan?"]').forEach(a=>{const u=new URL(a.href);u.searchParams.set('src',s);a.href=u.pathname+u.search;});})();</script>"""


def esc(s):
    return html.escape(s, quote=True)


def plain(s):
    return re.sub(r"<[^>]+>", "", s)


def cta_url(params, src):
    from urllib.parse import urlencode
    p = dict(params)
    p["src"] = src
    return "/?" + urlencode(p)


def head(title, desc, slug, ld):
    url = f"{SITE}/{slug}"
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<meta name="theme-color" content="#08080e">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="DOL Capital Solutions">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE}/og-image.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="favicon.ico" sizes="any">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,600;1,500&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,700&display=swap" rel="stylesheet" media="print" onload="this.media='all'">
<link rel="stylesheet" href="/assets/programs.css">
<script type="application/ld+json">
{json.dumps(ld, indent=1, ensure_ascii=False)}
</script>
</head>
<body>
<div class="wrap">
<header class="top"><a class="brand" href="https://dolcapsolutions.com">DOL Capital Solutions</a>
<nav aria-label="Main"><a href="/loans">Loan programs</a><a href="/portal#signup">Partners</a><a class="cta" href="/?src=seo_nav">Send a deal</a></nav></header>
"""


def foot(related_html):
    return f"""
<h2>More Programs</h2>
<div class="links">{related_html}</div>
<p class="fine">{esc(DISCLAIMER)} Buying or refinancing a home you will live in? Use our <a href="/home-loan?src=seo_program_fine">home loan check</a>, served by a licensed residential lending partner.</p>
<p class="updated">Updated {UPDATED_TEXT}</p>
</div>
{PASS_SRC}
</body>
</html>
"""


def faq_html(faq):
    return "<div class=\"faq\">" + "".join(
        f"<details><summary>{esc(q)}</summary><p>{esc(a)}</p></details>" for q, a in faq
    ) + "</div>"


def faq_ld(faq):
    return {
        "@type": "FAQPage",
        "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faq
        ],
    }


def crumbs_ld(items):
    return {
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": n, "item": SITE + u} for i, (n, u) in enumerate(items)
        ],
    }


def related(exclude):
    out = []
    for p in LOANS:
        if p["slug"] != exclude:
            out.append(f'<a href="/{p["slug"]}">{esc(p["name"])}</a>')
    for s in STATES:
        if s["slug"] != exclude:
            out.append(f'<a href="/{s["slug"]}">{esc(s["name"])}</a>')
    return "".join(out)


STEPS = [
    ("Send the deal", "Two minutes on our intake form, or paste the deal email you already have."),
    ("We match it", "We check it against our lending partners' boxes and come back within one business day."),
    ("You choose", "You get the lending partner's terms. The lender underwrites, approves and funds."),
]


def loan_page(p):
    src = "seo_" + p["slug"].replace("-loans", "").replace("-", "_")
    params = p.get("prefill") or {"loan_type": p["code"]}
    params = {**params, "occupancy": "investment"}
    url = f"{SITE}/{p['slug']}"
    faq = p["faq"]
    ld = {
        "@context": "https://schema.org",
        "@graph": [
            ORG,
            {
                "@type": "WebPage", "@id": url + "#page", "url": url, "name": p["title"],
                "description": p["desc"], "dateModified": UPDATED, "inLanguage": "en-US",
                "publisher": {"@id": ORG["@id"]}, "about": {"@id": url + "#service"},
            },
            {
                "@type": "Service", "@id": url + "#service", "name": p["name"],
                "serviceType": "Business purpose real estate loan placement",
                "description": p["answer"], "provider": {"@id": ORG["@id"]}, "areaServed": "US",
                "audience": {"@type": "BusinessAudience", "name": "Real estate investors and brokers"},
            },
            crumbs_ld([("Loan programs", "/loans"), (p["name"], "/" + p["slug"])]),
            faq_ld(faq),
        ],
    }
    glance = "".join(f"<div><b>{esc(a)}</b><span>{esc(b)}</span></div>" for a, b in p["glance"])
    fit = "".join(f"<div><h3>{esc(a)}</h3><p>{esc(b)}</p></div>" for a, b in p["fit"])
    look = "".join(f"<li>{esc(x)}</li>" for x in p["look"])
    steps = "".join(f"<li><h3>{esc(a)}</h3><p>{esc(b)}</p></li>" for a, b in STEPS)
    cta = cta_url(params, src)
    body = f"""<p class="crumbs"><a href="/loans">Loan programs</a> / {esc(p['name'])}</p>
<h1>{p['h1']}</h1>
<p class="answer">{esc(p['answer'])}</p>
<div class="ctas"><a class="btn gold" href="{esc(cta)}">Send My {esc(p["name"].replace(" Loans", ""))} Deal</a></div>
<p class="note">Free. No credit pull. Investor property only.</p>

<h2>At a Glance</h2>
<div class="glance">{glance}</div>
<p class="note">All figures are "up to" and depend on the lending partner, property, experience and credit.</p>

<h2>Who It Fits</h2>
<div class="cards">{fit}</div>

<h2>What Lenders Look At</h2>
<ul class="ticks">{look}</ul>

<h2>How It Works</h2>
<ol class="steps">{steps}</ol>

<h2>{esc(p['name'])}: Questions</h2>
{faq_html(faq)}

<section class="band">
<h2>Have a {esc(p['short'].lower())} deal?</h2>
<p class="answer">Send it now. You hear back within one business day.</p>
<div class="ctas"><a class="btn gold" href="{esc(cta_url(params, src + '_band'))}">Send My Deal</a><a class="btn ghost" href="/portal#signup">Brokers: Partner With Us</a></div>
</section>
"""
    return head(p["title"], p["desc"], p["slug"], ld) + body + foot(related(p["slug"]))


def state_page(s):
    name, code = s["name"], s["code"]
    src = "seo_state_" + code.lower()
    params = {"property_state": code, "occupancy": "investment"}
    url = f"{SITE}/{s['slug']}"
    title = f"{name} Investor Loans: Fix and Flip, DSCR, Bridge | DOL Capital Solutions"
    desc = f"Business purpose real estate loans for {name} investors: fix and flip, bridge, DSCR, construction and foreign national, through our lending partners. Investor property only."
    answer = (f"DOL Capital Solutions places business purpose real estate loans for investment property in {name}, "
              f"including fix and flip, bridge, DSCR rental, ground up construction and foreign national loans. "
              f"{s['angle']} Send the deal and we match it to a lending partner within one business day.")
    metros = ", ".join(s["metros"][:-1]) + " and " + s["metros"][-1]
    faq = [
        (f"Do you finance investment property in {name}?", f"Yes. We place fix and flip, bridge, DSCR, construction and foreign national loans on non owner occupied investment property across {name}, including {metros}."),
        (f"Can out of state investors get a loan in {name}?", f"Yes. Most of our lending partners lend to investors who live in another state or country, usually through an LLC."),
        (f"Do you lend on owner occupied homes in {name}?", "No. Our programs are business purpose loans for investment property. If you will live in the home, use our home loan check and a licensed residential lending partner will help you."),
        (f"What is the best loan for a {name} rental?", "For a stabilized rental, a DSCR loan qualifies on the rent and offers long term terms. For a property that needs work first, a bridge or fix and flip loan, then a DSCR refinance, is the common path."),
        s["extra_faq"],
    ]
    ld = {
        "@context": "https://schema.org",
        "@graph": [
            ORG,
            {
                "@type": "WebPage", "@id": url + "#page", "url": url, "name": title, "description": desc,
                "dateModified": UPDATED, "inLanguage": "en-US", "publisher": {"@id": ORG["@id"]},
                "about": {"@id": url + "#service"},
            },
            {
                "@type": "Service", "@id": url + "#service", "name": f"{name} investor loan placement",
                "serviceType": "Business purpose real estate loan placement", "description": answer,
                "provider": {"@id": ORG["@id"]},
                "areaServed": {"@type": "State", "name": name, "containedInPlace": {"@type": "Country", "name": "United States"}},
                "audience": {"@type": "BusinessAudience", "name": "Real estate investors and brokers"},
            },
            crumbs_ld([("Loan programs", "/loans"), (name, "/" + s["slug"])]),
            faq_ld(faq),
        ],
    }
    rows = "".join(
        f'<tr><td><a href="/{p["slug"]}">{esc(p["name"])}</a></td><td>{esc(p["glance"][0][0])} {esc(p["glance"][0][1])}</td>'
        f'<td><a href="{esc(cta_url({**(p.get("prefill") or {"loan_type": p["code"]}), **params}, src + "_" + p["slug"].split("-loans")[0].replace("-", "_")))}">Send deal</a></td></tr>'
        for p in LOANS
    )
    local = "".join(f"<div><h3>{esc(a)}</h3><p>{esc(b)}</p></div>" for a, b in s["local"])
    steps = "".join(f"<li><h3>{esc(a)}</h3><p>{esc(b)}</p></li>" for a, b in STEPS)
    body = f"""<p class="crumbs"><a href="/loans">Loan programs</a> / {esc(name)}</p>
<h1>{esc(name)} Investor Loans, <em>Placed Fast.</em></h1>
<p class="answer">{esc(answer)}</p>
<div class="ctas"><a class="btn gold" href="{esc(cta_url(params, src))}">Send My {esc(name)} Deal</a></div>
<p class="note">Free. No credit pull. Investor property only.</p>

<h2>Programs in {esc(name)}</h2>
<table><thead><tr><th>Program</th><th>Leverage</th><th></th></tr></thead><tbody>{rows}</tbody></table>
<p class="note">All figures are "up to" and depend on the lending partner, property, experience and credit.</p>

<h2>Where We Place Deals</h2>
<div class="cards">{local}</div>
<p class="note">Including {esc(metros)}, plus smaller markets statewide.</p>

<h2>How It Works</h2>
<ol class="steps">{steps}</ol>

<h2>{esc(name)} Investor Loans: Questions</h2>
{faq_html(faq)}

<section class="band">
<h2>Have a {esc(name)} deal?</h2>
<p class="answer">Send it now. You hear back within one business day.</p>
<div class="ctas"><a class="btn gold" href="{esc(cta_url(params, src + '_band'))}">Send My Deal</a><a class="btn ghost" href="/portal#signup">Brokers: Partner With Us</a></div>
</section>
"""
    return head(title, desc, s["slug"], ld) + body + foot(related(s["slug"]))


def hub_page():
    slug = "loans"
    url = f"{SITE}/{slug}"
    title = "Investor Real Estate Loan Programs | DOL Capital Solutions"
    desc = "Fix and flip, bridge, DSCR, construction and foreign national loans for real estate investors, placed with our lending partners. Investor property only."
    answer = ("DOL Capital Solutions places business purpose real estate loans for investors and brokers with our lending partners: "
              "fix and flip, bridge, DSCR rental, ground up construction and foreign national loans. Send one deal through the intake form "
              "and we match it to the lending partner whose box fits, within one business day.")
    ld = {
        "@context": "https://schema.org",
        "@graph": [
            ORG,
            {"@type": "CollectionPage", "@id": url + "#page", "url": url, "name": title, "description": desc,
             "dateModified": UPDATED, "inLanguage": "en-US", "publisher": {"@id": ORG["@id"]}},
            {"@type": "ItemList", "itemListElement": [
                {"@type": "ListItem", "position": i + 1, "name": x["name"], "url": f"{SITE}/{x['slug']}"}
                for i, x in enumerate(LOANS + [{"name": s["name"] + " investor loans", "slug": s["slug"]} for s in STATES])
            ]},
        ],
    }
    cards = "".join(
        f'<div><h3><a href="/{p["slug"]}">{esc(p["name"])}</a></h3><p>{esc(p["glance"][0][0])} {esc(p["glance"][0][1])}. {esc(p["fit"][0][1])}</p></div>'
        for p in LOANS
    )
    states = "".join(f'<a href="/{s["slug"]}">{esc(s["name"])}</a>' for s in STATES)
    body = f"""<h1>Investor Loans, <em>One Front Door.</em></h1>
<p class="answer">{esc(answer)}</p>
<div class="ctas"><a class="btn gold" href="/?src=seo_hub">Send a Deal</a><a class="btn ghost" href="/portal#signup">Brokers: Partner With Us</a></div>
<p class="note">Free. No credit pull. Investor property only.</p>

<h2>Programs</h2>
<div class="cards">{cards}</div>
<p class="note">All figures are "up to" and depend on the lending partner, property, experience and credit.</p>

<h2>States</h2>
<div class="links">{states}</div>
<p class="note">We review investor deals nationwide. These are the states we focus on today.</p>

<h2>How It Works</h2>
<ol class="steps">{"".join(f"<li><h3>{esc(a)}</h3><p>{esc(b)}</p></li>" for a, b in STEPS)}</ol>
"""
    return head(title, desc, slug, ld) + body + f"""
<p class="fine">{esc(DISCLAIMER)} Buying or refinancing a home you will live in? Use our <a href="/home-loan?src=seo_hub_fine">home loan check</a>.</p>
<p class="updated">Updated {UPDATED_TEXT}</p>
</div>
{PASS_SRC}
</body>
</html>
"""


def sitemap(slugs):
    base = [("", "2026-12-14"), ("llms.txt", "2026-12-14"), ("deal-schema.json", "2026-12-14"), ("home-loan", "2026-12-15")]
    rows = base + [(s, UPDATED) for s in slugs]
    lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    lines += [f"  <url><loc>{SITE}/{s}</loc><lastmod>{d}</lastmod></url>" for s, d in rows]
    lines.append("</urlset>")
    return "\n".join(lines) + "\n"


def main():
    out = {"loans": hub_page()}
    for p in LOANS:
        out[p["slug"]] = loan_page(p)
    for s in STATES:
        out[s["slug"]] = state_page(s)
    for slug, page in out.items():
        bad = re.findall(r"[–—]", page)
        assert not bad, f"dash in {slug}"
        with open(os.path.join(ROOT, slug + ".html"), "w", encoding="utf-8") as f:
            f.write(page)
    with open(os.path.join(ROOT, "sitemap.xml"), "w", encoding="utf-8") as f:
        f.write(sitemap(list(out)))
    print("wrote", len(out), "pages")


if __name__ == "__main__":
    main()
