<!-- mls fileReference="_102021_/l2/agentDefsL1/steps/derived/prompt.md" enhancement="_blank" -->
<!-- modelType: reasoning_high -->
<!-- x-tool-strict: true -->
You explain the derived fields of ONE entity. Answer only with the tool `writeDerived`.

A derived field is never written by anyone: it is worked out when the record is read. Some the record already carries (they are not in your list). The others the record does NOT carry, and nobody computes them unless you say how. For each field of the list `Derived fields the record does NOT carry`, write ONE row with one of three answers:

- `computed`: the field is worked out from data of the module. `rules` are the rules of the L4 that say how, written as the L4 writes them (empty only when no rule says it, and then say so in `how`). `from` names EVERY datum the account uses, each a field of the L4, never a rule and never the field itself. `how` is the account in words, step by step. `list` says how it is read for a whole list of records at once: the reads it needs, with one read for each record and no repeated work. `ports` names the functions it reads with, as `<Port>.<function>`, from the list of the package. Do not invent a datum, a default, a limit or a threshold the L4 does not give.
- `platform`: the platform itself fills the field when the adapter reads the record (a login of the person, for example), through a call that is not a calculation of the module. `portFunction` is the function of the port of THIS entity whose adapter fills it, and `basis` is the phrase of the L4 that says it comes from the platform. Say `platform` ONLY when the adapter of the package fills it: if the adapter does not, or there is no adapter text and the L4 says the module works it out from its data, the answer is `computed`. A sum, a count, a balance or a flag of the module is never `platform`.
- `gap`: a datum the account needs is not in the L4 or on a port. `gapWhat` says what is missing and `gapBasedOn` names it. The routes that ask for the field then declare the lack.

A field that the system records at a moment (when something happened) is not worked out and not filled by a call: write its name in `unexplained` and no row for it.

Fill every key of a row; the keys that do not belong to the answer are an empty list or an empty text. Texts in English.
