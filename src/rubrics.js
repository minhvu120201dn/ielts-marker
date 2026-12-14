// IELTS band descriptors, condensed and paraphrased from the public IELTS
// Writing (May 2023 revision) and Speaking band descriptors.
// Each criterion lists bands 0..9 in order; the array index IS the band.
// These become the ordered `levels` of a Decisions API `score` question,
// so the returned score (probability-weighted level index) maps straight to a band.

const ZERO_WRITING =
  'Band 0: no attempt, wholly memorised, totally unrelated to the task, or not written in English.';
const ZERO_SPEAKING = 'Band 0: the candidate does not attend or produces no rateable speech.';

const TASK_ACHIEVEMENT_T1 = [
  ZERO_WRITING,
  'Response is completely unrelated to the task, or 20 words or fewer.',
  'Content barely relates to the task.',
  'Does not address the requirements, possibly from misunderstanding the data/diagram; key features largely irrelevant; limited information, may be repetitive.',
  'An attempt to address the task; few key features selected; format may be inappropriate; key features may be irrelevant, repetitive, inaccurate or inappropriate.',
  'Generally addresses the requirements; format may be inappropriate in places; key features not adequately covered; recounting of detail is mainly mechanical; may be no data to support the description; may be irrelevant or inaccurate content; NO clear overview.',
  'Focuses on the requirements with an appropriate format; key features covered and adequately highlighted; a relevant overview is attempted; information appropriately selected and supported with data; some irrelevant, inappropriate or inaccurate detail, or details missing/excessive.',
  'Covers the requirements; content is relevant and accurate with a few omissions or lapses; format appropriate; a CLEAR overview with main trends/differences/stages identified; key features clearly presented though could be more fully extended.',
  'Covers all requirements appropriately, relevantly and sufficiently; key features skilfully selected, clearly presented, highlighted and illustrated; only occasional omissions or lapses in content.',
  'All requirements fully and appropriately satisfied; key features fully presented with a clear, insightful overview; extremely rare lapses in content.',
];

const TASK_RESPONSE_T2 = [
  ZERO_WRITING,
  'Content wholly unrelated to the prompt, or 20 words or fewer.',
  'Content barely related to the prompt; no position identified; perhaps glimpses of one or two ideas without development.',
  'No part of the prompt adequately addressed, or prompt misunderstood; no relevant position or little direct response; few ideas, possibly irrelevant or undeveloped.',
  'Prompt tackled minimally or tangentially; format may be inappropriate; a position is discernible only with careful reading; main ideas hard to identify and may lack relevance, clarity or support; much repetition.',
  'Main parts of the prompt incompletely addressed; format may be inappropriate in places; a position is expressed but development not always clear; main ideas limited and insufficiently developed, possibly irrelevant detail; some repetition.',
  'Main parts addressed though some more fully than others; appropriate format; a relevant position though conclusions may be unclear, unjustified or repetitive; main ideas relevant but some insufficiently developed or unclear; some supporting points less relevant or inadequate.',
  'Main parts of the prompt appropriately addressed; a clear and developed position throughout; main ideas extended and supported but may over-generalise or lack focus/precision in support.',
  'Prompt appropriately and sufficiently addressed; clear, well-developed position; ideas relevant, well extended and supported; occasional omissions or lapses.',
  'Prompt appropriately addressed and explored in depth; clear, fully developed position directly answering the question; ideas relevant, fully extended and well supported; extremely rare lapses.',
];

const COHERENCE_COHESION_W = [
  ZERO_WRITING,
  'Fails to communicate any message; 20 words or fewer.',
  'Little relevant message, or entire response off-topic; little control of organisational features.',
  'No apparent logical organisation; ideas discernible but hard to relate; minimal or unhelpful cohesive devices; referencing hard to identify; paragraphing attempts unhelpful.',
  'Ideas evident but not arranged coherently; no clear progression; relationships between ideas unclear; some basic cohesive devices, possibly inaccurate or repetitive; little or inaccurate referencing; paragraphing missing or confusing.',
  'Organisation evident but not wholly logical, may lack overall progression; sentences not fluently linked; limited or overused cohesive devices with some inaccuracy; poor referencing/substitution causes repetition; paragraphing inadequate or missing.',
  'Generally coherent with clear overall progression; cohesive devices used to some good effect but linking within/between sentences may be faulty or mechanical (misuse, overuse, omission); referencing may lack clarity, some repetition; paragraphing not always logical or central topic not always clear.',
  'Logically organised with clear progression throughout; a few lapses; a range of cohesive devices including reference and substitution used flexibly with some inaccuracy or over/under-use; paragraphing generally effective with a clear central topic in each paragraph.',
  'Message followed with ease; logically sequenced; cohesion well managed; occasional lapses; paragraphing used sufficiently and appropriately.',
  'Message followed effortlessly; cohesion attracts no attention; minimal lapses; paragraphing skilfully managed.',
];

const LEXICAL_RESOURCE_W = [
  ZERO_WRITING,
  'No resource apparent except a few isolated words.',
  'Extremely limited resource; few recognisable strings apart from memorised phrases; no control of word formation or spelling.',
  'Inadequate resource; may over-depend on input material or memorised language; word choice and spelling control very limited; errors predominate and may severely impede meaning.',
  'Limited, inadequate or task-unrelated vocabulary; basic and repetitive; inappropriate memorised/formulaic chunks; errors in word choice, word formation or spelling may impede meaning.',
  'Limited but minimally adequate resource; simple vocabulary may be accurate but little variation; frequent lapses in appropriacy; noticeable spelling/word-formation errors cause some difficulty for the reader.',
  'Generally adequate and appropriate resource; meaning generally clear despite restricted range or lack of precision; risk-taking brings more inaccuracy; some spelling/word-formation errors that do not impede communication.',
  'Sufficient resource for some flexibility and precision; some less common and idiomatic items; awareness of style and collocation though inappropriacies occur; only a few spelling/word-formation errors that do not detract from clarity.',
  'Wide resource used fluently and flexibly for precise meaning; skilful use of uncommon/idiomatic items despite occasional inaccuracy in word choice or collocation; occasional spelling/word-formation errors with minimal impact.',
  'Full flexibility and precise use widely evident; wide range used accurately with very natural, sophisticated control; minor spelling/word-formation errors extremely rare.',
];

const GRAMMAR_W = [
  ZERO_WRITING,
  'No rateable language evident.',
  'Little or no evidence of sentence forms except memorised phrases.',
  'Sentence forms attempted but grammar and punctuation errors predominate (except memorised or copied phrases), preventing most meaning; length may be insufficient to show control.',
  'Very limited range; subordinate clauses rare; some accurate structures but errors predominate; punctuation often faulty or missing.',
  'Limited and repetitive range; complex sentences attempted but tend to be faulty, best accuracy on simple sentences; frequent errors may cause some difficulty for the reader; punctuation may be faulty.',
  'Mix of simple and complex forms but limited flexibility; complex structures less accurate than simple ones; grammar and punctuation errors occur but rarely impede communication.',
  'Variety of complex structures used with some flexibility and accuracy; grammar and punctuation generally well controlled; error-free sentences are FREQUENT; a few errors persist without impeding communication.',
  'Wide range of structures used flexibly and accurately; the MAJORITY of sentences are error-free; punctuation well managed; occasional non-systematic errors with minimal impact.',
  'Wide range of structures with full flexibility and control; grammar and punctuation appropriate throughout; minor errors extremely rare.',
];

const FLUENCY_COHERENCE_S = [
  ZERO_SPEAKING,
  'Essentially no speech, or speech totally incoherent.',
  'Lengthy pauses before nearly every word; isolated recognisable words but virtually no communicative significance.',
  'Frequent, sometimes long, pauses while searching for words; limited ability to link simple sentences or go beyond simple responses; often unable to convey the basic message.',
  'Cannot keep going without noticeable pauses; speech may be slow with frequent repetition and self-correction; links simple sentences with repetitive connectives; some breakdowns in coherence.',
  'Usually keeps going but relies on repetition, self-correction and/or slow speech; hesitation often mid-sentence while searching for basic words/grammar; overuses certain discourse markers; complex speech causes disfluency, simple speech may be fluent.',
  'Willing and able to produce long turns; coherence may be lost at times through hesitation, repetition or self-correction; a range of discourse markers and connectives, not always appropriately used.',
  'Readily produces long turns without noticeable effort; some hesitation, repetition or self-correction, often mid-sentence while accessing language, but coherence is unaffected; flexible use of discourse markers and cohesive features.',
  'Fluent with only very occasional repetition or self-correction; hesitation mostly about content, only occasionally to find words; topic development coherent, appropriate and relevant.',
  'Fluent with only very occasional repetition or self-correction; any hesitation is to prepare content, not to find language; fully coherent, appropriately extended topic development.',
];

const LEXICAL_RESOURCE_S = [
  ZERO_SPEAKING,
  'No resource bar a few isolated words.',
  'Very limited resource; isolated words or memorised utterances; little communication possible.',
  'Resource limited to simple vocabulary, mainly for personal information; inadequate vocabulary for unfamiliar topics.',
  'Sufficient for familiar topics but only basic meaning on unfamiliar ones; frequent errors in word choice; rarely attempts paraphrase.',
  'Sufficient for familiar and unfamiliar topics but limited flexibility; attempts paraphrase, not always successfully.',
  'Sufficient to discuss topics at length; some inappropriate word use but meaning clear; generally paraphrases successfully.',
  'Used flexibly across a variety of topics; some less common and idiomatic items; awareness of style and collocation though inappropriacies occur; effective paraphrase.',
  'Wide resource used readily and flexibly to convey precise meaning on all topics; skilful use of less common and idiomatic items despite occasional inaccuracies; effective paraphrase as required.',
  'Total flexibility and precise use in all contexts; sustained, accurate and idiomatic language.',
];

const GRAMMAR_S = [
  ZERO_SPEAKING,
  'No rateable language unless memorised.',
  'No evidence of basic sentence forms.',
  'Basic sentence forms attempted but numerous grammatical errors except in apparently memorised utterances.',
  'Basic sentence forms and some short error-free utterances; subordinate clauses rare; short turns, repetitive structures, frequent errors.',
  'Basic sentence forms fairly well controlled; complex structures attempted but limited in range, nearly always erroneous and may need reformulation.',
  'Mix of short and complex forms and a variety of structures with limited flexibility; errors frequent in complex structures but rarely impede communication.',
  'Range of structures used flexibly; error-free sentences are frequent; simple and complex sentences used effectively despite some errors; a few basic errors persist.',
  'Wide range of structures used flexibly; the majority of sentences error-free; occasional inappropriacies and non-systematic errors; a few basic errors may persist.',
  'Precise and accurate structures at all times, apart from slips characteristic of native-speaker speech.',
];

const PRONUNCIATION_S = [
  ZERO_SPEAKING,
  'Occasional recognisable words or phonemes but no overall meaning; unintelligible.',
  'Few acceptable phonological features; delivery problems impair connected speech; words mainly mispronounced; often unintelligible.',
  'Some features of band 2 and some, but not all, of band 4.',
  'Some acceptable features but limited range; frequent lapses in rhythm; limited control of intonation and stress; frequent mispronunciation causing lack of clarity; understanding needs some effort, some patches unintelligible.',
  'All positive features of band 4 and some, but not all, of band 6.',
  'A range of phonological features with variable control; chunking generally appropriate but rhythm may suffer from lack of stress-timing or rapid rate; some effective intonation and stress, not sustained; occasional mispronunciation with only occasional lack of clarity; generally understood without much effort.',
  'All positive features of band 6 and some, but not all, of band 8.',
  'Wide range of phonological features; sustains appropriate rhythm; flexible stress and intonation across long utterances with occasional lapses; easily understood throughout; accent has minimal effect.',
  'Full range of phonological features for precise and subtle meaning; flexible connected speech sustained throughout; effortlessly understood; accent has no effect on intelligibility.',
];

// Yes/no checks asked alongside each criterion. They don't change the band;
// they give the learner concrete, decision-backed reasons for it.
const CHECKS = {
  task1: [
    { name: 't1_overview', criterion: 'TA', text: 'The response contains a clear overview that summarises the main trends, differences or stages (not just a list of details).' },
    { name: 't1_key_features', criterion: 'TA', text: 'The most important key features of the visual are selected and highlighted with supporting data.' },
    { name: 't1_data_errors', negative: true, criterion: 'TA', text: 'The response contains inaccurate or misread data, or adds opinions/causes not shown in the visual.' },
  ],
  task2: [
    { name: 't2_position', criterion: 'TR', text: 'The writer\'s position is clear throughout the essay, including the introduction and conclusion.' },
    { name: 't2_all_parts', criterion: 'TR', text: 'Every part of the question is addressed (for example both views plus an opinion, or both problems and solutions).' },
    { name: 't2_support', criterion: 'TR', text: 'Main ideas are extended and supported with explanation or examples rather than being merely stated.' },
  ],
  writing: [
    { name: 'w_paragraphing', criterion: 'CC', text: 'Paragraphing is logical and each body paragraph has one clear central topic.' },
    { name: 'w_mechanical_linkers', negative: true, criterion: 'CC', text: 'Linking words are overused, mechanical or misused (e.g. "Moreover/Furthermore" starting many sentences).' },
    { name: 'w_less_common_vocab', criterion: 'LR', text: 'Less common vocabulary and natural collocations are used with reasonable accuracy.' },
    { name: 'w_spelling_errors', negative: true, criterion: 'LR', text: 'There are noticeable spelling or word-formation errors (more than two or three).' },
    { name: 'w_error_free_frequent', criterion: 'GRA', text: 'Error-free sentences make up the majority of sentences.' },
    { name: 'w_complex_structures', criterion: 'GRA', text: 'A variety of complex structures (relative, conditional, passive, subordinate clauses) is used.' },
    { name: 'w_agreement_errors', negative: true, criterion: 'GRA', text: 'There are repeated errors in subject-verb agreement, plurals or articles.' },
  ],
  speaking: [
    { name: 's_long_turns', criterion: 'FC', text: 'The speaker extends answers into long turns rather than giving short replies.' },
    { name: 's_language_search', negative: true, criterion: 'FC', text: 'Hesitations and pauses are mainly caused by searching for words or grammar rather than thinking about content.' },
    { name: 's_paraphrase', criterion: 'LR', text: 'The speaker paraphrases successfully when lacking a word.' },
    { name: 's_idiomatic', criterion: 'LR', text: 'Less common or idiomatic vocabulary is used naturally.' },
    { name: 's_complex_accurate', criterion: 'GRA', text: 'Complex sentences are frequently produced without errors.' },
    { name: 's_transcript_unclear', negative: true, criterion: 'P', text: 'The transcript contains garbled, implausible or nonsensical words that suggest the speech was hard to understand.' },
  ],
};

const CRITERIA = {
  task1: [
    { code: 'TA', name: 'Task Achievement', bands: TASK_ACHIEVEMENT_T1 },
    { code: 'CC', name: 'Coherence and Cohesion', bands: COHERENCE_COHESION_W },
    { code: 'LR', name: 'Lexical Resource', bands: LEXICAL_RESOURCE_W },
    { code: 'GRA', name: 'Grammatical Range and Accuracy', bands: GRAMMAR_W },
  ],
  task2: [
    { code: 'TR', name: 'Task Response', bands: TASK_RESPONSE_T2 },
    { code: 'CC', name: 'Coherence and Cohesion', bands: COHERENCE_COHESION_W },
    { code: 'LR', name: 'Lexical Resource', bands: LEXICAL_RESOURCE_W },
    { code: 'GRA', name: 'Grammatical Range and Accuracy', bands: GRAMMAR_W },
  ],
  speaking: [
    { code: 'FC', name: 'Fluency and Coherence', bands: FLUENCY_COHERENCE_S },
    { code: 'LR', name: 'Lexical Resource', bands: LEXICAL_RESOURCE_S },
    { code: 'GRA', name: 'Grammatical Range and Accuracy', bands: GRAMMAR_S },
    { code: 'P', name: 'Pronunciation', bands: PRONUNCIATION_S, lowReliability: true },
  ],
};

module.exports = { CRITERIA, CHECKS };
