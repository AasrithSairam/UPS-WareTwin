export const GUIDES = {
  home: {
    what: 'Today in one look.',
    steps: ['Check the four numbers at the top.', 'Read "Needs attention" first.', 'Press New job to give out work.'],
    more: 'Overdue means a job passed its due time and is not finished.',
  },
  orders: {
    what: 'A customer asked a company for goods. Follow it to the truck and to the customer.',
    steps: ['Press New order: pick the company, its boxes, the customer, the truck.', 'Press "Release to workers" to give the boxes out as jobs.', 'Watch the four steps fill in as workers tap the boxes.'],
    more: 'Orders for later days stay in storage. Tomorrow uses today\'s unfinished boxes plus tomorrow\'s orders.',
  },
  stock: {
    what: 'Every box: whose it is, where it is, how long it stays.',
    steps: ['Click a company to see only its boxes.', 'Free stock can be put into a new order.', 'Press Receive boxes when goods arrive.'],
    more: '"Stays until" is the estimate the company gave. Red means it is due to leave within 3 days.',
  },
  map: {
    what: 'The warehouse in 3D. Click any box.',
    steps: ['Drag to turn it, scroll to zoom.', 'Click a box to see its order and due time.', 'Press "Create a job for this box" to send it out.'],
    more: 'A glowing box has a job. Click a worker to see how tired they are.',
  },
  jobs: {
    what: 'Give out work. One job is one box to one truck.',
    steps: ['Pick a box, a truck and how urgent it is.', 'Press "Suggest worker". The reason is shown.', 'The worker taps the box sticker, then the truck sticker.'],
    more: 'The suggestion skips anyone on a break or too tired. Age is never used.',
  },
  crew: {
    what: 'Who is working, how fast, and how tired.',
    steps: ['Pace shows who is quicker or slower than expected.', 'The drain bar shows tiredness. Red needs rest.', 'Press Tea or Lunch when someone starts a break.'],
    more: 'Pace compares real time with expected time for the same job. It needs several finished jobs.',
  },
  tracker: {
    what: 'Expected time against real time.',
    steps: ['Choose a time range.', 'Look for jobs where the two are far apart.'],
    more: 'If they are far apart often, learn again on the Data and model screen.',
  },
  tomorrow: {
    what: 'Rehearse the next working day.',
    steps: ['Read the four cards at the top.', 'Add a rush from one company to test a busy day.', 'Press Show details to see where jobs get stuck.'],
    more: 'Nothing is saved. Both ways get the same jobs. On a light day they look alike.',
  },
  demand: {
    what: 'Why more boxes may come, and how many.',
    steps: ['Read the reason beside each category.', 'Fix any percentage you know is wrong.', 'Press "Plan for this" to check room and workers.'],
    more: 'Dates and reasons come from news and calendars. The percentages are assumptions.',
  },
  surge: {
    what: 'Check a big incoming batch before it arrives.',
    steps: ['Type what is coming, how many boxes, and when.', 'Press the button and read the Room and Workers cards.', 'Click an option to see its cost, then save the plan.'],
    more: 'Money amounts are in rupees and start as guesses. Replace them with your real costs.',
  },
  model: {
    what: 'Where WareTwin learns job times.',
    steps: ['Create sample data if the warehouse is new.', 'Press "Learn from past jobs".', 'Try it: pick a box and a truck.'],
    more: 'It is tested on the newest jobs it has not seen. Sample jobs are marked and can be deleted.',
  },
  setup: {
    what: 'Describe your warehouse here.',
    steps: ['Add floors, then shelves named A, B, C.', 'Add boxes, trucks and workers.', 'Give a worker a login so they can use the phone.'],
    more: 'Sticker codes are made when you save a box or a truck.',
  },
  past: {
    what: 'The exact past jobs the system learned from.',
    steps: ['Filter by worker or day.', 'Compare expected time with actual time.', 'Press Download to get every row.'],
    more: 'These are generated sample jobs. Real taps appear on the Jobs screen.',
  },
  settings: {
    what: 'The rules behind tiredness and Smart pick.',
    steps: ['Change a number only if your warehouse differs.', 'Press Save.', 'Press Reset to go back.'],
    more: 'These are starting assumptions, not facts about your warehouse.',
  },
}
