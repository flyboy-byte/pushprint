// What the cards say. Each card has lines for different sizes of year, two per size, and a person
// keeps the same one every time they play. Small years get kind lines, not hype.
export const lines = {
  opener: [[0, 'The first thing you put on record.', 'Every album starts somewhere. Yours started here.']],
  volume: [
    [0, 'A soft month, still on the tape.', 'Quiet pressing. Every copy counts.'],
    [20, 'The month the levels came up.', 'You found the volume knob.'],
    [100, 'The meters were in the red.', 'Neighbours were definitely complaining.'],
    [400, 'That was not a month. That was a tour.', 'Speakers have been reported blown.'],
  ],
  week: [
    [0, 'A short set, played well.', 'Seven days, a few good takes.'],
    [15, 'A week with a proper groove.', 'You stayed in the pocket all week.'],
    [75, 'Seven days with no skips.', 'Straight through, both sides.'],
    [250, 'A whole box set in one week.', 'Did anyone check on you that week?'],
  ],
  day: [
    [0, 'One good session.', 'A single worth keeping.'],
    [8, 'You had something to say that day.', 'The day it all came out.'],
    [30, 'One take after another.', 'Recorded live, no overdubs.'],
    [100, 'That day needs its own box set.', 'Whatever you drank, label it.'],
  ],
  streak: [
    [0, 'A little run. They add up.', 'Short, tidy, on beat.'],
    [7, 'A full week without lifting the needle.', 'You kept it spinning.'],
    [30, 'A month on repeat.', 'The record never got a rest.'],
    [100, 'Past a hundred. The needle is filing a complaint.', 'This is no longer a streak. It is a lifestyle.'],
  ],
  weekday: [[0, 'The day your needle drops most.', 'If you have a release day, it is this one.']],
  weekend: [
    [0, 'Weekends were mostly for rest. Good.', 'You left the studio dark on weekends.'],
    [10, 'A few after-hours sessions.', 'Some of the good stuff came out on a Saturday.'],
    [25, 'Weekends are part of the tour.', 'The studio stays open on Saturdays.'],
    [45, 'The weekend is the main stage.', 'Monday is when you recover.'],
  ],
  comeback: [
    [0, 'You came back. That is the whole story.', 'A short break, then the needle dropped.'],
    [30, 'The reunion nobody saw coming.', 'Back from the break with new material.'],
    [90, 'A legend returns.', 'They said you had retired.'],
  ],
  rotation: [
    [0, 'You spread it around. This one led.', 'A close chart, with one on top.'],
    [40, 'The one you kept going back to.', 'Your most played, by a distance.'],
    [75, 'Basically a concept album about this.', 'There were other repos. Allegedly.'],
  ],
  opened: [
    [0, 'A few knocks on a few doors.', 'Each one is somebody else’s inbox.'],
    [25, 'You kept the collaborators busy.', 'A steady stream of features.'],
    [150, 'Reviewers know your name.', 'You are the reason for the notification badge.'],
  ],
  milestone: [
    [0, 'The first plaque on the wall.', 'Officially certified.'],
    [500, 'Gold. Hang it somewhere obvious.', 'The label would like a word about a sequel.'],
    [2500, 'Multi-platinum behaviour.', 'You need a bigger wall.'],
  ],
  grooves: [
    [0, 'Every spike is a day you turned up.', 'A rare pressing: few grooves, all yours.'],
    [60, 'One spike for each day you committed.', 'Run a finger round it. That was your year.'],
    [200, 'Hardly a smooth patch on it.', 'More groove than gap.'],
  ],
};

// Small stable number from a name, so wording does not change between visits.
function seed(text) {
  let value = 0;
  for (const letter of text) value = (value * 31 + letter.codePointAt(0)) >>> 0;
  return value;
}

export function say(id, size, who) {
  const row = lines[id].filter(([from]) => size >= from).at(-1);
  return row[1 + seed(who + id) % (row.length - 1)];
}

// Listener types, most distinctive first. The first that fits is yours; the next is your other side.
export const types = [
  {name: 'Limited Pressing', test: f => f.activeDays < 20, line: 'Few copies, no filler.', proof: f => ['Days on record', f.activeDays]},
  {name: 'The Marathon', test: f => f.streak >= 30, line: 'You do not do singles. You do side-long tracks.', proof: f => ['Longest run', f.streak + ' days']},
  {name: 'One-Hit Wonder', test: f => f.topShare >= 75, line: 'One song, and you played it until it was perfect.', proof: f => ['Top repo share', f.topShare + '%']},
  {name: 'Weekend DJ', test: f => f.weekendShare >= 35, line: 'The booth opens Friday night.', proof: f => ['Weekend share', f.weekendShare + '%']},
  {name: 'Comeback Tour', test: f => f.gap >= 45, line: 'Gone for a while. Back louder.', proof: f => ['Longest silence', f.gap + ' days']},
  {name: 'Crate Digger', test: f => f.repos >= 15, line: 'Always another record to try.', proof: f => ['Repositories', f.repos]},
  {name: 'The Drop', test: f => f.monthShare >= 40, line: 'All build-up, then everything at once.', proof: f => ['Loudest month', f.monthShare + '%']},
  {name: 'Steady Rotation', test: () => true, line: 'No gimmicks. You just keep playing.', proof: f => ['Active days', f.activeDays]},
];
