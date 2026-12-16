// WHY: the GST pack's source register and sources, every link fetched on 8 December 2026; ones that failed are left out.
export const register: {
  rows: { backs: string; id?: string; title: string; url: string }[]
  title: string
}[] = [
  {
    rows: [
      {
        backs: "Time of supply: earlier of invoice or payment for services",
        id: "R3",
        title: "CGST Act s.12, 13",
        url: "https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter4/section13_v1.00.html",
      },
      {
        backs: "Value is transaction value; GST not in value; discounts",
        id: "R4",
        title: "CGST Act s.15",
        url: "https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter4/section15_v1.00.html",
      },
      {
        backs: "Invoices; credit notes, time limit, conditions",
        id: "R7",
        title: "CGST Act s.31, 34",
        url: "https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter7/section34_v1.00.html",
      },
      {
        backs: "Domestic place of supply: stays at property, events where held",
        id: "R9",
        title: "IGST Act s.12",
        url: "https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_IGST_Act/active/chapterv/section12_v1.00.html",
      },
      {
        backs:
          "Foreign recipient: stay at property, presence services where performed, events where held",
        id: "R10",
        title: "IGST Act s.13",
        url: "https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_IGST_Act/active/chapterv/section13_v1.00.html",
      },
      {
        backs: "Service rates: S.No 7 (9963), 8 (9964), 23 (9985), 30 (9992), 34 (9996), 35 (9997)",
        id: "R11",
        title: "Notification 11/2017-Central Tax (Rate)",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1000997/ENG/Notifications",
      },
      {
        backs:
          'Rewrote S.No 7 on "value of supply" per unit per day; defined restaurant service, outdoor catering, hotel accommodation',
        id: "R12",
        title: "Notification 20/2019-CT(R)",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1000907/ENG/Notifications",
      },
      {
        backs: "Removed the ₹1,000 floor from S.No 7(i)",
        id: "R13",
        title: "Notification 03/2022-CT(R)",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1009433/ENG/Notifications",
      },
      {
        backs: 'Omitted "declared tariff"; new "specified premises" with opt-in and opt-out',
        id: "R14",
        title: "Notification 05/2025-CT(R)",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1010273/ENG/Notifications",
      },
      {
        backs:
          "Stays ≤ ₹7,500 to 2.5% CGST without ITC; cinema ≤ ₹100 to 2.5%; IPL-type and casinos to 20%; wellness 2.5% without ITC; cab option 9%",
        id: "R15",
        title: "Notification 15/2025-CT(R)",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1010453/ENG/Notifications",
      },
      {
        backs: "Same-line ITC for 5% stays, restaurants, outdoor catering, capped at 2.5% CGST",
        id: "R16",
        title: "Notification 06/2026-CT(R)",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1010783/ENG/Notifications",
      },
      {
        backs: "The gazette copy of the rate changes from 1 Nov 2026",
        title: "eGazette: notifications 06/2026 to 08/2026",
        url: "https://egazette.gov.in/WriteReadData/2026/277456.pdf",
      },
      {
        backs: "Exemptions: entries 12, 13, 34, 79, 80, 81",
        id: "R21",
        title: "Notification 12/2017-Central Tax (Rate)",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1000996/ENG/Notifications",
      },
      {
        backs: "Omitted entry 14 (stays under ₹1,000); rewrote entry 80",
        id: "R23",
        title: "Notification 04/2022-CT(R)",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1009434/ENG/Notifications",
      },
      {
        backs:
          'Two rates, 5% and 18%, plus 40%; stays ≤ ₹7,500 "12% with ITC" to "5% without ITC"; wellness to 5%',
        id: "R36",
        title: "56th GST Council recommendations",
        url: "https://gstcouncil.gov.in/sites/default/files/2025-09/press_release_press_information_bureau.pdf",
      },
      {
        backs: "FAQ 71 stays 5%; 72 wellness 5%; 74 IPL 40%; 75 tickets ≤ ₹500 exempt, else 18%",
        id: "R37",
        title: "FAQs on the 56th GST Council decisions",
        url: "https://gstcouncil.gov.in/sites/default/files/2025-09/faq_0.pdf",
      },
      {
        backs:
          "Price excludes taxes; extra bed example; homestays below threshold via ECO need not register",
        id: "R39",
        title: "Circular 27/01/2018-GST",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1003039/ENG/Circulars",
      },
      {
        backs: "Cancellation forfeitures taxed as the principal supply",
        id: "R43",
        title: "Circular 178/10/2022-GST",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1003115/ENG/Circulars",
      },
      {
        backs: "A villa let only whole is one unit of accommodation",
        id: "R55",
        title: "Advance ruling, ISPRAVA Hospitality Pvt Ltd",
        url: "https://gstcouncil.gov.in/sites/default/files/AAR/mah_aar_52_2019-20_b-39_17.03.2020_ihpl.pdf",
      },
      {
        backs: "Meals billed with a room count toward the unit's value, even if shown separately",
        id: "R56",
        title: "Advance ruling, Orsino Hotels & Resorts LLP",
        url: "https://comtax.wb.gov.in/GST/GST_Advance_Ruling/09WBAAR2025-26_20250822.pdf",
      },
    ],
    title: "GST on stays",
  },
  {
    rows: [
      {
        backs: 'Defines aggregate turnover, "electronic commerce", "electronic commerce operator"',
        id: "R1",
        title: "CGST Act s.2(6), 2(44), 2(45)",
        url: "https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter1/section2_v1.00.html",
      },
      {
        backs: 'Lets notified services be taxed on the operator "as if he is the supplier"',
        id: "R2",
        title: "CGST Act s.9(5)",
        url: "https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter3/section9_v1.00.html",
      },
      {
        backs:
          "₹20 lakh / ₹10 lakh threshold; compulsory registration of 9(5) payers and TCS operators; per-State registration",
        id: "R6",
        title: "CGST Act s.22, 23, 24, 25",
        url: "https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter6/section24_v1.00.html",
      },
      {
        backs: "TCS on net value of supplies, excluding 9(5) services",
        id: "R8",
        title: "CGST Act s.52",
        url: "https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter10/section52_v1.00.html",
      },
      {
        backs:
          "s.9(5) list: (i) passenger transport, (ii) accommodation unless supplier liable to register, (iii) housekeeping, (iv) restaurant, (v) delivery",
        id: "R25",
        title: "Notification 17/2017-Central Tax (Rate)",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1000990/ENG/Notifications",
      },
      {
        backs: "Added housekeeping to the 9(5) list",
        id: "R26",
        title: "Notification 23/2017-CT(R)",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1000984/ENG/Notifications",
      },
      {
        backs: "Added restaurant service (clause (iv)) and any motor vehicle to 9(5)",
        id: "R27",
        title: "Notification 17/2021-CT(R)",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1000875/ENG/Notifications",
      },
      {
        backs: "Omnibus split out of clause (i)",
        id: "R28",
        title: "Notification 16/2023-CT(R)",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1009897/ENG/Notifications",
      },
      {
        backs: '"specified premises" in 17/2017 follows 11/2017 clause (xxxvi)',
        id: "R29",
        title: "Notification 08/2025-CT(R)",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1010276/ENG/Notifications",
      },
      {
        backs: "Added local delivery as clause (v)",
        id: "R30",
        title: "Notification 17/2025-CT(R)",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1010455/ENG/Notifications",
      },
      {
        backs: "Clause (v) now delivery services other than postal and courier",
        id: "R31",
        title: "Notification 09/2026-CT(R)",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1010786/ENG/Notifications",
      },
      {
        backs: "TCS rate under s.52",
        id: "R32",
        title: "Notification 52/2018-Central Tax",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1000746/ENG/Notifications",
      },
      {
        backs: 'TCS cut to "0.25 per cent." CGST (0.5% total)',
        id: "R33",
        title: "Notification 15/2024-Central Tax",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1010100/ENG/Notifications",
      },
      {
        backs:
          "Service suppliers through a TCS operator, turnover ≤ ₹20 lakh (₹10 lakh special States), need not register, except 9(5) supplies",
        id: "R34",
        title: "Notification 65/2017-Central Tax",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1000808/ENG/Notifications",
      },
      {
        backs: "TCS from 1% to 0.5%",
        id: "R35",
        title: "53rd GST Council recommendations",
        url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2027982",
      },
      {
        backs: "Same-line ITC; 9(5) clarity amendment; simpler registration for small ECO sellers",
        id: "R38",
        title: "57th GST Council recommendations",
        url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2320934",
      },
      {
        backs:
          "ECO pays restaurant GST in cash, including for unregistered restaurants; no ITC reversal",
        id: "R40",
        title: "Circular 167/23/2021-GST",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1003081/ENG/Circulars",
      },
      {
        backs:
          "For all 9(5) services: no ITC reversal; 9(5) tax in cash only; credit usable for own services",
        id: "R41",
        title: "Circular 240/34/2024-GST",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1003254/ENG/Circulars",
      },
      {
        backs: "With several operators in one sale, the one that pays the supplier collects TCS",
        id: "R45",
        title: "Circular 194/06/2023-GST",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1003168/ENG/Circulars",
      },
      {
        backs:
          "Q8 TCS registration in each State; Q10 TCS registration separate from the normal GSTIN",
        id: "R53",
        title: "FAQs on TCS under GST (Law Committee, GST Council)",
        url: "https://cbic-gst.gov.in/pdf/FAQs-TCS-30-11-2018.pdf",
      },
    ],
    title: "s.9(5) and TCS",
  },
  {
    rows: [
      {
        backs: "ITC conditions; blocked credits",
        id: "R5",
        title: "CGST Act s.16, 17",
        url: "https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter5/section17_v1.00.html",
      },
      {
        backs: "RBI payment aggregators covered by the ≤ ₹2,000 card settlement exemption",
        id: "R42",
        title: "Circular 245/02/2025-GST",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1003261/ENG/Circulars",
      },
      {
        backs: "Escrow, settlement and merchant onboarding for gateways",
        id: "R49",
        title: "Master Direction on Regulation of Payment Aggregator (PA)",
        url: "https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12896",
      },
      {
        backs: "Cashfree's UPI, card and foreign card rates",
        title: "Cashfree payment gateway charges",
        url: "https://www.cashfree.com/payment-gateway-charges/",
      },
      {
        backs: "Razorpay's payment rates and Route's split fee",
        title: "Razorpay pricing",
        url: "https://razorpay.com/pricing/",
      },
      {
        backs: "Easy Split's fee, holds and refunds",
        title: "Cashfree Easy Split FAQ",
        url: "https://www.cashfree.com/docs/payments/split/faq",
      },
    ],
    title: "Commission and gateway",
  },
  {
    rows: [
      {
        backs:
          "Tour operator same-line ITC; S.No 23(ii) housekeeping; 23(iii) other support services 9%",
        id: "R17",
        title: "Notification 1/2018-CT(R)",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1000959/ENG/Notifications",
      },
      {
        backs: "S.No 34(iii) theme and water parks 9%; 34(iiia) casinos, race clubs, IPL-type",
        id: "R18",
        title: "Notification 06/2021-CT(R)",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1000886/ENG/Notifications",
      },
      {
        backs: "Split cinema tickets at ₹100",
        id: "R19",
        title: "Notification 27/2018-CT(R)",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1000932/ENG/Notifications",
      },
      {
        backs: "Same-line ITC wording for motor cab; race club item 34(iv)",
        id: "R20",
        title: "Notification 12/2023-CT(R)",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1009893/ENG/Notifications",
      },
      {
        backs: "Entry 81: admission up to ₹500 per person exempt, planetarium added",
        id: "R22",
        title: "Notification 2/2018-CT(R)",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1000958/ENG/Notifications",
      },
      {
        backs: "57th Council exemptions; none for stays, events or tours",
        id: "R24",
        title: "Notification 07/2026-CT(R)",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1010784/ENG/Notifications",
      },
      {
        backs:
          "Amusement parks at 18% versus casino or IPL entry; cloud kitchens are restaurant service (para 3.4)",
        id: "R44",
        title: "Circular 164/20/2021-GST",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1002901/ENG/Circulars",
      },
      {
        backs: "57th Council service clarifications; none on stays, events or ECOs",
        id: "R46",
        title: "Circular 266/12/2026-GST",
        url: "https://taxinformation.cbic.gov.in/view-pdf/1003358/ENG/Circulars",
      },
      {
        backs: "State List entry 62: local bodies may still tax entertainments and amusements",
        id: "R50",
        title: "Constitution (101st Amendment) Act, 2016 s.17",
        url: "https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2016_consti_amend_act/active/section17_v1.00.html",
      },
      {
        backs:
          "Rides, guides and sightseeing without transport and stay are support services at 18%",
        id: "R57",
        title: "Advance ruling, Crown Tours and Travels",
        url: "https://gstcouncil.gov.in/sites/default/files/AAR/aar_order_no_25_crown_tours_and_travels.pdf",
      },
      {
        backs: "Arranging stays alone is not tour operating",
        id: "R58",
        title: "Advance ruling, Golden Vacations Tours and Travels",
        url: "https://comtax.wb.gov.in/GST/GST_Advance_Ruling/26WBAAR2019-20_20190923.pdf",
      },
      {
        backs: "Entry 80 read strictly: only arts or culture coaching is exempt",
        id: "R59",
        title: "Appellate advance ruling, Omnisoft Technologies Pvt Ltd",
        url: "https://www.gstcouncil.gov.in/sites/default/files/2024-02/guj_gaaar_2019_1_dtd_02.01.19.pdf",
      },
    ],
    title: "Experiences",
  },
  {
    rows: [
      {
        backs:
          "TDS 0.1% of gross by e-commerce operator; ₹5 lakh individual or HUF exemption with PAN; 5% without PAN",
        id: "R47",
        title:
          "Income-tax Act, 2025 s.393(1) Table Sl. 8(v) and Note 3; s.393(4) Table Sl. 11; s.397(2)(b)(i)(C); s.402(12) to (14), (34)",
        url: "https://egazette.gov.in/WriteReadData/2025/265620.pdf",
      },
      {
        backs:
          "TDS without GST shown separately when cut at credit; fees the seller bills the buyer are in the gross amount",
        id: "R51",
        title:
          "CBDT Circular No. 20 of 2023 (copy on taxguru.in; the CBDT site refuses automated reads)",
        url: "https://taxguru.in/income-tax/cbdt-issues-guidelines-tds-section-194-o-income-tax-act-1961.html",
      },
      {
        backs: "Circulars under the 1961 Act stay in force where not inconsistent",
        id: "R52",
        title: "Income-tax Act, 2025 s.536(2)(j)",
        url: "https://egazette.gov.in/WriteReadData/2025/265620.pdf",
      },
    ],
    title: "TDS",
  },
  {
    rows: [
      {
        backs: "How Airbnb splits its fee between guest and host",
        title: "Airbnb service fees",
        url: "https://www.airbnb.co.in/help/article/1857",
      },
      {
        backs: "The 15.5% host-only fee in the booking test",
        title: "Airbnb host fee",
        url: "https://www.airbnb.co.in/resources/hosting-homes/a/how-much-does-airbnb-charge-hosts-288",
      },
      {
        backs: "GST on Airbnb's own fee to India hosts",
        title: "Airbnb GST for India hosts",
        url: "https://www.airbnb.co.in/help/article/1991",
      },
      {
        backs: "Airbnb collects and pays a stay's GST",
        title: "Airbnb tax collection in India",
        url: "https://www.airbnb.co.in/help/article/2286",
      },
      {
        backs: "TDS Airbnb holds back from a payout",
        title: "Airbnb TDS for India listings",
        url: "https://www.airbnb.co.in/help/article/2883",
      },
      {
        backs: "Airbnb's fee on experiences",
        title: "Airbnb experience fees",
        url: "https://www.airbnb.co.in/help/article/3164",
      },
      {
        backs: "How Booking.com's commission works",
        title: "Booking.com commission",
        url: "https://partner.booking.com/en-gb/help/commission-invoices-tax/commission/how-much-commission-do-i-pay",
      },
      {
        backs: "TCS on a host's payout; the page still says 1%",
        title: "Go-MMT: what is TCS",
        url: "https://partners.go-mmt.com/support/solutions/articles/81000385146-what-is-tcs-",
      },
      {
        backs: "18% GST on the platform's commission",
        title: "Go-MMT: 18% GST on commission",
        url: "https://partners.go-mmt.com/support/solutions/articles/81000382630-why-do-makemytrip-and-goibibo-charge-18-gst-on-commission-even-if-the-sell-price-of-the-property-is-",
      },
      {
        backs: "A host with no GST registration can still list",
        title: "Go-MMT: a property with no GSTIN",
        url: "https://ingommt.goibibo.com/support/solutions/articles/81000228642-can-i-partner-with-makemytrip-and-goibibo-if-my-property-is-not-gstn-registered-",
      },
      {
        backs: "The platform pays a stay's GST, so the host gets none",
        title: "Go-MMT: GST under s.9(5)",
        url: "https://ingommt.goibibo.com/support/solutions/articles/81000385145-why-am-i-not-receiving-gst-amount-against-the-bookings-",
      },
      {
        backs: "Who invoices the guest, and at what price",
        title: "Go-MMT: the guest invoice",
        url: "https://ingommt.goibibo.com/support/solutions/articles/81000382631-at-what-price-should-i-raise-the-invoice-to-the-guest-",
      },
      {
        backs: "Go-MMT's list of TDS and TCS answers",
        title: "Go-MMT: TDS and TCS articles",
        url: "https://partners.go-mmt.com/support/solutions/folders/81000285064",
      },
      {
        backs: "EaseMyTrip's booking terms",
        title: "EaseMyTrip terms",
        url: "https://www.easemytrip.com/terms.html",
      },
      {
        backs: "The 2025 hotel GST rates, as a guest sees them",
        title: "Cleartrip: new GST rate on hotel rooms",
        url: "https://www.cleartrip.com/all-offers/new-gst-rate-on-hotel-rooms/",
      },
      {
        backs: "Ticket terms for events",
        title: "District event booking terms",
        url: "https://www.district.in/policies/events/booking-terms/",
      },
      {
        backs: "Ticket terms for events",
        title: "Zomaland terms",
        url: "https://www.zomato.com/policies/zomaland/",
      },
      {
        backs: "How Vrbo works out its booking fee",
        title: "Vrbo pay-per-booking",
        url: "https://help.vrbo.com/articles/How-is-the-booking-fee-calculated",
      },
      {
        backs: "A villa's price as a guest sees it",
        title: "StayVista villa page",
        url: "https://www.stayvista.com/villa/the-redstone-villa",
      },
    ],
    title: "Platform fee pages",
  },
]
