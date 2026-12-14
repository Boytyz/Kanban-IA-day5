"""Starting points for a new board."""

from app.models import Board, Template

# Each column is (title, [(card title, card details), ...]).
ColumnSpec = tuple[str, list[tuple[str, str]]]


def _board(columns: list[ColumnSpec]) -> Board:
    board_columns = []
    cards = {}
    for column_number, (title, column_cards) in enumerate(columns, start=1):
        card_ids = []
        for card_title, details in column_cards:
            card_id = f"card-{len(cards) + 1}"
            cards[card_id] = {"id": card_id, "title": card_title, "details": details}
            card_ids.append(card_id)
        board_columns.append(
            {
                "id": f"col-{column_number}",
                "title": title,
                "cardIds": card_ids,
                # The last column of every template holds the finished cards.
                "done": column_number == len(columns),
            }
        )
    return Board.model_validate({"columns": board_columns, "cards": cards})


WELCOME_NAME = "Welcome board"
WELCOME_DESCRIPTION = "A guided tour. Follow the cards from left to right."

_TEMPLATES: dict[str, tuple[str, str, list[ColumnSpec]]] = {
    "basic": (
        "Simple",
        "Three columns for any kind of work.",
        [("To do", []), ("In progress", []), ("Done", [])],
    ),
    "project": (
        "Project",
        "From first idea to delivery, with a review step.",
        [("Backlog", []), ("To do", []), ("In progress", []), ("Review", []), ("Done", [])],
    ),
    "software": (
        "Software sprint",
        "A development team's sprint board.",
        [
            ("Backlog", []),
            ("Ready", []),
            ("In development", []),
            ("Code review", []),
            ("Testing", []),
            ("Released", []),
        ],
    ),
    "content": (
        "Content calendar",
        "Plan articles, videos or posts.",
        [("Ideas", []), ("Writing", []), ("Editing", []), ("Scheduled", []), ("Published", [])],
    ),
    "weekly": (
        "Weekly planner",
        "Organise a week of personal tasks.",
        [("This week", []), ("Today", []), ("Waiting", []), ("Done", [])],
    ),
    "welcome": (
        "Guided tour",
        "A board with example cards that explain how the app works.",
        [
            (
                "To do",
                [
                    (
                        "Start here: move this card",
                        "Drag this card to the next column. Columns are the steps of your "
                        "work; a card moves to the right as it progresses.",
                    ),
                    (
                        "Open a card to see everything about it",
                        "Click a card to open it. You can set a priority, a due date, "
                        "labels, a person in charge and a checklist of small steps.",
                    ),
                    (
                        "Add your own card",
                        'Use "Add a card" at the bottom of a column. A card is one task: '
                        "give it a short title that starts with a verb.",
                    ),
                ],
            ),
            (
                "In progress",
                [
                    (
                        "Shape the board to your way of working",
                        "Click a column title to rename it. Use the column menu to move it, "
                        'limit how many cards it may hold, or delete it. "Add column" '
                        "creates a new step.",
                    ),
                    (
                        "Ask the assistant",
                        'Open the assistant with the "Assistant" button and write what you '
                        'want, for example "Add three cards to prepare a birthday party".',
                    ),
                ],
            ),
            (
                "Review",
                [
                    (
                        "Work with other people",
                        'Use "Share" to invite someone by username. Editors can change the '
                        "board; viewers can only read it.",
                    ),
                ],
            ),
            (
                "Done",
                [
                    (
                        "Finished cards end up here",
                        "This column is marked as a done column (see its menu). The progress bar "
                        "at the top of the board counts the cards that reached it.",
                    ),
                ],
            ),
        ],
    ),
}


def list_templates() -> list[Template]:
    return [
        Template(id=key, name=name, description=description, columns=[c[0] for c in columns])
        for key, (name, description, columns) in _TEMPLATES.items()
    ]


def build(template_id: str) -> Board | None:
    """Return a fresh board for a template, or None if there is no such template."""
    template = _TEMPLATES.get(template_id)
    return _board(template[2]) if template else None
