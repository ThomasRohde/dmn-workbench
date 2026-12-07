# PSD2: exemptions from strong customer authentication

Model file: `psd2-sca-exemptions.dmn`. Description made on 7 December 2026 with the skill `executive-description`.

> This text is a sample of what the skill `executive-description` gives. The model is an example of DMN Workbench. It is not legal advice, and it is not the policy of a bank.

## In brief

The model answers one question: must a payment service provider apply strong customer authentication for an action of a user? It gives one of three answers: "Required", "Not required" or "Must not be applied". The rules come from Articles 10 to 18 and the Annex of Commission Delegated Regulation (EU) 2018/389, as amended in 2022. All 139 test cases pass, and each rule has a test and a source. The model has nine assumptions, where the Regulation is silent or not clear. An owner of the policy must confirm them before the model is used.

## What the model decides

The model has one result for the business, **Strong customer authentication**. It has three possible answers:

- **Required.** The provider must authenticate the user with strong customer authentication.
- **Not required.** One exemption or more applies. This answer is a permission: the provider is allowed not to authenticate, but it can still authenticate.
- **Must not be applied.** The user views account information through an account information service provider, and Article 10a(1) prohibits the check.

The model also gives the list of the exemptions that apply (**Exemptions that apply**). More than one exemption can apply to one payment.

The model decides for one action at a time. It does not decide if the provider obeys the Regulation as a whole. It does not calculate the fraud rate of the provider. It does not do the risk analysis of a payment.

## What the model must know

The model needs five groups of facts.

**The action of the user** (**Request**). The action is one of four: a payment, a view of account information, a change to a list of trusted beneficiaries, or a change to a series of recurring transactions. For a payment, the model must know:

- the channel: contactless at a point of sale, remote, unattended terminal, or other;
- the instrument: card, credit transfer, or other;
- the amount in EUR;
- if the payment is the first payment of a series, a subsequent payment of a series, or not in a series;
- if the payment is a transport fare or a parking fee;
- if the payee is on the list of trusted beneficiaries of the payer;
- if the payer and the payee are the same person, and if the two accounts are at the same provider;
- if the payment uses a dedicated corporate payment process, and if the competent authorities are satisfied with its security.

**Earlier payments** (**Since last SCA**). The total amount and the number of the earlier payments of the same kind since the last strong customer authentication.

**The view of account information** (**Account view**). The model must know if the access is direct or through an account information service provider. It must know if the access is limited to the balance or to the transactions of the last 90 days, and if it shows sensitive payment data. It must also know if this is the first access, the number of days since the last strong customer authentication, and if the provider has reasons that relate to fraud.

**The provider** (**Provider**). The model must know if the provider complies with Article 2 (transaction monitoring), and if it records and monitors its fraud data each quarter. It must also know the fraud rate of the provider in per cent, and if the provider had to stop its use of the risk analysis exemption.

**The risk indicators** (**Risk indicators found**). The list of the indicators that the real-time risk analysis of the provider found for this payment. There are six possible indicators:

- an abnormal spending or behavioural pattern of the payer;
- unusual information about the device or software access of the payer;
- a malware infection in a session of the authentication procedure;
- a known fraud scenario;
- an abnormal location of the payer;
- a high-risk location of the payee.

The model does not say which system or which person gives each fact.

## How the model decides

The model makes the decision in four steps. The first step that gives an answer wins.

**Step 1: actions that always need the check.** The answer is "Required" when the user creates or amends a list of trusted beneficiaries. The answer is also "Required" when the user creates or amends a series of recurring transactions, or makes the first payment of a series. No exemption changes this answer.

**Step 2: access through an account information service provider.** This step applies only when the user views account information through such a provider, and the access is limited and shows no sensitive payment data. Then:

- the answer is "Required" at the first access, or when more than 180 days have elapsed since the last check;
- if not, the answer is "Not required" when the provider has reasons that relate to fraud: the provider is allowed to authenticate the user;
- if not, the answer is "Must not be applied".

**Step 3: the exemptions.** The model examines nine exemptions. When one or more applies, the answer is "Not required".

**Step 4: no exemption.** When no exemption applies, the answer is "Required".

### The nine exemptions

Each exemption has the same form. The model examines the conditions in a fixed order, and the first condition that fails stops the exemption. Thus the model can always give the reason and the clause.

Two general conditions are part of most exemptions. Condition A: the provider complies with Article 2. Condition B: the provider records and monitors its fraud data (Article 21(1)).

| Exemption | It applies when | General conditions |
|---|---|---|
| Direct account access (Art. 10) | The user views account information directly. The access is limited and shows no sensitive payment data. It is not the first access, and not more than 180 days have elapsed since the last check. | A and B |
| Contactless (Art. 11) | A contactless payment at a point of sale of EUR 50 or less, in the cumulative limits below. | A and B |
| Unattended terminal (Art. 12) | A payment at an unattended terminal for a transport fare or a parking fee. There is no limit for the amount. | A and B |
| Trusted beneficiary (Art. 13(2)) | A payment to a payee on the list of trusted beneficiaries of the payer. | A and B |
| Recurring transaction (Art. 14(2)) | A subsequent payment of a series with the same amount and the same payee. | A and B |
| Same person (Art. 15) | A credit transfer where the payer and the payee are the same person, and the two accounts are at the same provider. | A and B |
| Low value (Art. 16) | A remote payment of EUR 30 or less, in the cumulative limits below. | B only |
| Corporate process (Art. 17) | A payment through a dedicated corporate payment process, when the competent authorities are satisfied with its security. | B only |
| Risk analysis (Art. 18) | A remote payment that poses a low level of risk (see below), when the provider did not have to stop its use of this exemption. | A and B |

**Cumulative limits.** The contactless exemption and the low-value exemption have a limit for one payment and two limits for a group of payments. The limit for one payment always applies. Of the two other limits, it is sufficient that the payment obeys one.

| | Limit for one payment | Limit for the total of the earlier payments | Limit for the number of payments |
|---|---|---|---|
| Contactless (Art. 11) | EUR 50 | EUR 150 | 5, with this payment included |
| Low value (Art. 16) | EUR 30 | EUR 100 | 5 earlier payments |

The earlier payments are those since the last strong customer authentication.

**Low level of risk.** A remote payment poses a low level of risk when two conditions are true. The amount is not more than the amount limit that the fraud rate of the provider permits. The real-time risk analysis found none of the six risk indicators. The amount limit comes from the Annex of the Regulation:

| Amount limit | Fraud rate for cards, not more than | Fraud rate for credit transfers, not more than |
|---|---|---|
| EUR 500 | 0.01 per cent | 0.005 per cent |
| EUR 250 | 0.06 per cent | 0.01 per cent |
| EUR 100 | 0.13 per cent | 0.015 per cent |

When the fraud rate is higher than the last row, the risk analysis exemption does not apply. It also does not apply to a payment that is not a card payment or a credit transfer.

### The part for the wizard

The model has a second part that is not a business rule. It guides a wizard, which asks a user one question at a time. This part has no limits or rules of its own. It uses the rules above to find the next question, and it stops when no later answer can change the result.

## Where the rules come from

- **Commission Delegated Regulation (EU) 2018/389** of 27 November 2017, Official Journal L 69, 13.3.2018, page 23. The model follows Articles 10 to 18 and the Annex, with Articles 2 and 19 to 21.
- **Commission Delegated Regulation (EU) 2022/2360** of 3 August 2022, Official Journal L 312, 5.12.2022, page 1. It replaced Article 10 and added Article 10a. It applies from 25 July 2023. It changed the limit of 90 days to 180 days.

The model follows the amended text. The maker of the model read the text in December 2026. A note in the model says that the EU prepares new rules for payment services. Each rule of the Regulation in the model has its clause as its source.

## Assumptions and limits

The Regulation is silent or not clear in nine places. The maker of the model made a choice in each place:

1. Each action in the model is in the scope of Article 97(1) of Directive (EU) 2015/2366. Thus the answer is "Required" when no exemption applies. The model does not include the Directive.
2. "Complies with Article 2" and "monitors fraud data" are one yes or no answer each. The model does not examine their parts.
3. Articles 11 and 16 say "(a) and (b) or (c)". The model reads this as "(a), and one of (b) and (c)".
4. Article 11(c): the number of contactless payments includes the payment itself. This is the stricter reading.
5. Article 10a does not depend on Article 2 or on Article 21(1).
6. Article 10a: when paragraph 2 and paragraph 3 apply at the same time, paragraph 2 wins.
7. Annex: a payment that is not a card payment or a credit transfer has no amount limit for the risk analysis exemption.
8. Article 20(2) and (3), the stop of the risk analysis exemption, are one yes or no answer.
9. The duties of Article 13(1) and Article 14(1) win when an exemption applies at the same time. This is the stricter reading.

The model does not include the duties of the provider that give no answer for one action. These are the factors of the risk scoring (Article 18(3)), the audit of the fraud rates (Article 19(2) and (3)), and the reports to the competent authorities (Article 20(1) and (4), Article 21(2)). The contingency mechanism of Article 10a(4) is also not in the model.

## How the model is checked

- The model has 139 test cases. All 139 pass.
- The model has 152 rules: 102 from the Regulation and 50 for the wizard and the titles. Each rule has a test and a source.
- Each of the nine assumptions has a test case.
- The maker compared the wizard part with the full decision for 6000 random sets of answers. The two results were the same each time.

## Points for your attention

1. **Confirm the nine assumptions.** Each one is a reading of the law that a person with authority must accept or change. Assumptions 4 and 9 are the stricter of two possible readings.
2. **Name the source of each fact.** The model does not say who gives the fraud rate, the risk indicators and the two yes or no answers about the provider. The answer is only as good as these facts.
3. **Monitor the law.** The model follows the text in force in December 2026, and the EU prepares new rules.

## Words used

- **Strong customer authentication (SCA):** a check of the identity of a user with two or more independent elements, as EU payment law defines it.
- **Payment service provider:** the bank or other company that makes the payment or keeps the account.
- **Account information service provider:** a company that shows a user the information of the accounts that the user has at other providers.
- **Exemption:** a case where the Regulation permits the provider not to apply strong customer authentication.
- **Trusted beneficiary:** a payee that the payer put on a list, so that later payments to this payee need no new check.
- **Remote payment:** a payment that the user starts through the internet or through a device for distance communication.
- **Fraud rate:** the value of the fraudulent payments of a provider as a part of the value of all its payments of the same kind. Article 19(1) of the Regulation says how to calculate it. The model does not calculate it.
- **Amount limit of the risk analysis exemption:** the Regulation calls it the "exemption threshold value".
- **Competent authority:** the public authority that supervises the provider.
