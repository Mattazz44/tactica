import asyncio
import json
import logging
import re
import unicodedata

from google import genai
from google.genai import types
import httpx

from app.config import DEFAULT_GEMINI_FALLBACK_MODELS, settings

logger = logging.getLogger(__name__)

THESPORTSDB_SEARCH_URL = "https://www.thesportsdb.com/api/v1/json/123/searchplayers.php"

# Cache expanded full names in memory to avoid repeating lookups.
_FULL_NAME_CACHE: dict[str, str] = {}

# Curated normalized mapping from abbreviated eFootball names to TheSportsDB-friendly full names.
KNOWN_FULL_NAMES: dict[str, str] = {
    # Goalkeepers
    "m neuer": "Manuel Neuer",
    "t courtois": "Thibaut Courtois",
    "a becker": "Alisson Becker",
    "alisson": "Alisson Becker",
    "ederson": "Ederson Moraes",
    "e moraes": "Ederson Moraes",
    "j oblak": "Jan Oblak",
    "m ter stegen": "Marc-Andre ter Stegen",
    "m a ter stegen": "Marc-Andre ter Stegen",
    "g donnarumma": "Gianluigi Donnarumma",
    "m maignan": "Mike Maignan",
    "e martinez": "Emiliano Martinez",
    "y sommer": "Yann Sommer",
    "g kobel": "Gregor Kobel",
    "d costa": "Diogo Costa",
    "d raya": "David Raya",
    "g vicario": "Guglielmo Vicario",
    "a onana": "Andre Onana",
    "j pickford": "Jordan Pickford",
    "u simon": "Unai Simon",
    "o kahn": "Oliver Kahn",
    "p cech": "Petr Cech",
    "p schmeichel": "Peter Schmeichel",
    "i casillas": "Iker Casillas",
    "g buffon": "Gianluigi Buffon",
    "dida": "Dida",
    "j cesar": "Julio Cesar",
    "s given": "Shay Given",
    # Bayern / Bundesliga stars (including examples from user)
    "j kimmich": "Joshua Kimmich",
    "m de ligt": "Matthijs de Ligt",
    "t muller": "Thomas Muller",
    "j musiala": "Jamal Musiala",
    "h kane": "Harry Kane",
    "l sane": "Leroy Sane",
    "a davies": "Alphonso Davies",
    "d upamecano": "Dayot Upamecano",
    "k min jae": "Kim Min-jae",
    "m kim": "Kim Min-jae",
    "l goretzka": "Leon Goretzka",
    "s gnabry": "Serge Gnabry",
    "k coman": "Kingsley Coman",
    "k laimer": "Konrad Laimer",
    "r guerreiro": "Raphael Guerreiro",
    "m olise": "Michael Olise",
    "j palhinha": "Joao Palhinha",
    "a pavlovic": "Aleksandar Pavlovic",
    "m tel": "Mathys Tel",
    "e dier": "Eric Dier",
    "n mazraoui": "Noussair Mazraoui",
    "f wirtz": "Florian Wirtz",
    "j frimpong": "Jeremie Frimpong",
    "a grimaldo": "Alejandro Grimaldo",
    "g xhaka": "Granit Xhaka",
    "j tah": "Jonathan Tah",
    "n schlotterbeck": "Nico Schlotterbeck",
    "j brandt": "Julian Brandt",
    "k adeyemi": "Karim Adeyemi",
    "s guirassy": "Serhou Guirassy",
    "x simons": "Xavi Simons",
    "l openda": "Lois Openda",
    "b sesko": "Benjamin Sesko",
    # Defenders
    "v van dijk": "Virgil van Dijk",
    "w saliba": "William Saliba",
    "r araujo": "Ronald Araujo",
    "r dias": "Ruben Dias",
    "a rudiger": "Antonio Rudiger",
    "e militao": "Eder Militao",
    "d alaba": "David Alaba",
    "d carvajal": "Dani Carvajal",
    "f mendy": "Ferland Mendy",
    "t hernandez": "Theo Hernandez",
    "b pavard": "Benjamin Pavard",
    "a bastoni": "Alessandro Bastoni",
    "f dimarco": "Federico Dimarco",
    "d dumfries": "Denzel Dumfries",
    "j kounde": "Jules Kounde",
    "p cubarsi": "Pau Cubarsi",
    "a balde": "Alejandro Balde",
    "j cancelo": "Joao Cancelo",
    "a hakimi": "Achraf Hakimi",
    "n mendes": "Nuno Mendes",
    "marquinhos": "Marquinhos",
    "j gvardiol": "Josko Gvardiol",
    "k walker": "Kyle Walker",
    "j stones": "John Stones",
    "m akanji": "Manuel Akanji",
    "n ake": "Nathan Ake",
    "t alexander arnold": "Trent Alexander-Arnold",
    "a robertson": "Andrew Robertson",
    "i konate": "Ibrahima Konate",
    "g magalhaes": "Gabriel Magalhaes",
    "b white": "Ben White",
    "j timber": "Jurrien Timber",
    "c romero": "Cristian Romero",
    "m van de ven": "Micky van de Ven",
    "p porro": "Pedro Porro",
    "l martinez cb": "Lisandro Martinez",
    "d dalot": "Diogo Dalot",
    "l shaw": "Luke Shaw",
    "r james": "Reece James",
    "m cucurella": "Marc Cucurella",
    "g bremer": "Gleison Bremer",
    "f tomori": "Fikayo Tomori",
    "s ramos": "Sergio Ramos",
    "p maldini": "Paolo Maldini",
    "a nesta": "Alessandro Nesta",
    "f cannavaro": "Fabio Cannavaro",
    "f beckenbauer": "Franz Beckenbauer",
    "r carlos": "Roberto Carlos",
    "cafu": "Cafu",
    "p lahm": "Philipp Lahm",
    "j zanetti": "Javier Zanetti",
    "l thuram": "Lilian Thuram",
    "c puyol": "Carles Puyol",
    "m costacurta": "Alessandro Costacurta",
    "a costacurta": "Alessandro Costacurta",
    "t adams": "Tony Adams",
    "l dixon": "Lee Dixon",
    "r ferdinand": "Rio Ferdinand",
    "n vidic": "Nemanja Vidic",
    # Midfielders
    "rodri": "Rodri",
    "j bellingham": "Jude Bellingham",
    "f valverde": "Federico Valverde",
    "l modric": "Luka Modric",
    "t kroos": "Toni Kroos",
    "e camavinga": "Eduardo Camavinga",
    "a tchouameni": "Aurelien Tchouameni",
    "a guler": "Arda Guler",
    "k de bruyne": "Kevin De Bruyne",
    "b silva": "Bernardo Silva",
    "p foden": "Phil Foden",
    "m kovacic": "Mateo Kovacic",
    "i gundogan": "Ilkay Gundogan",
    "m odegaard": "Martin Odegaard",
    "d rice": "Declan Rice",
    "a mac allister": "Alexis Mac Allister",
    "d szoboszlai": "Dominik Szoboszlai",
    "r gravenberch": "Ryan Gravenberch",
    "w endo": "Wataru Endo",
    "b fernandes": "Bruno Fernandes",
    "casemiro": "Casemiro",
    "c casemiro": "Casemiro",
    "k mainoo": "Kobbie Mainoo",
    "m ugarte": "Manuel Ugarte",
    "c palmer": "Cole Palmer",
    "e fernandez": "Enzo Fernandez",
    "m caicedo": "Moises Caicedo",
    "pedri": "Pedri",
    "gavi": "Gavi",
    "p gavi": "Gavi",
    "f de jong": "Frenkie de Jong",
    "d olmo": "Dani Olmo",
    "n barella": "Nicolo Barella",
    "h calhanoglu": "Hakan Calhanoglu",
    "h mkhitaryan": "Henrikh Mkhitaryan",
    "d frattesi": "Davide Frattesi",
    "t reijnders": "Tijjani Reijnders",
    "s tonali": "Sandro Tonali",
    "b guimaraes": "Bruno Guimaraes",
    "vitinha": "Vitinha",
    "j neves": "Joao Neves",
    "w zaire emery": "Warren Zaire-Emery",
    "f ruiz": "Fabian Ruiz",
    "r de paul": "Rodrigo De Paul",
    "koke": "Koke",
    "m llorente": "Marcos Llorente",
    "p vieira": "Patrick Vieira",
    "r gullit": "Ruud Gullit",
    "f rijkaard": "Frank Rijkaard",
    "c makelele": "Claude Makelele",
    "l matthaus": "Lothar Matthaus",
    "e davids": "Edgar Davids",
    "c seedorf": "Clarence Seedorf",
    "a pirlo": "Andrea Pirlo",
    "x alonso": "Xabi Alonso",
    "a iniesta": "Andres Iniesta",
    "xavi": "Xavi Hernandez",
    "x hernandez": "Xavi Hernandez",
    "s busquets": "Sergio Busquets",
    "s gerrard": "Steven Gerrard",
    "f lampard": "Frank Lampard",
    "p scholes": "Paul Scholes",
    "d beckham": "David Beckham",
    "z zidane": "Zinedine Zidane",
    "kaka": "Kaka",
    "m platini": "Michel Platini",
    "w sneijder": "Wesley Sneijder",
    "r van der vaart": "Rafael van der Vaart",
    "g silva": "Gilberto Silva",
    "n kante": "N'Golo Kante",
    # Forwards & Wingers
    "k mbappe": "Kylian Mbappe",
    "e haaland": "Erling Haaland",
    "vinicius jr": "Vinicius Junior",
    "vini jr": "Vinicius Junior",
    "v junior": "Vinicius Junior",
    "m salah": "Mohamed Salah",
    "r leao": "Rafael Leao",
    "l messi": "Lionel Messi",
    "c ronaldo": "Cristiano Ronaldo",
    "neymar": "Neymar",
    "neymar jr": "Neymar",
    "r lewandowski": "Robert Lewandowski",
    "l yamal": "Lamine Yamal",
    "raphinha": "Raphinha",
    "b saka": "Bukayo Saka",
    "g martinelli": "Gabriel Martinelli",
    "k havertz": "Kai Havertz",
    "l trossard": "Leandro Trossard",
    "g jesus": "Gabriel Jesus",
    "l diaz": "Luis Diaz",
    "d nunez": "Darwin Nunez",
    "c gakpo": "Cody Gakpo",
    "d jota": "Diogo Jota",
    "f chiesa": "Federico Chiesa",
    "h son": "Heung-Min Son",
    "s son": "Heung-Min Son",
    "son heung min": "Heung-Min Son",
    "m rashford": "Marcus Rashford",
    "a garnacho": "Alejandro Garnacho",
    "r hojlund": "Rasmus Hojlund",
    "rodrygo": "Rodrygo",
    "b diaz": "Brahim Diaz",
    "endrick": "Endrick",
    "o dembele": "Ousmane Dembele",
    "b barcola": "Bradley Barcola",
    "g ramos": "Goncalo Ramos",
    "r kolo muani": "Randal Kolo Muani",
    "a griezmann": "Antoine Griezmann",
    "j alvarez": "Julian Alvarez",
    "a sorloth": "Alexander Sorloth",
    "n williams": "Nico Williams",
    "i williams": "Inaki Williams",
    "l martinez": "Lautaro Martinez",
    "m thuram": "Marcus Thuram",
    "d vlahovic": "Dusan Vlahovic",
    "k yildiz": "Kenan Yildiz",
    "v osimhen": "Victor Osimhen",
    "k kvaratskhelia": "Khvicha Kvaratskhelia",
    "r lukaku": "Romelu Lukaku",
    "c pulisic": "Christian Pulisic",
    "a morata": "Alvaro Morata",
    "p dybala": "Paulo Dybala",
    "v gyokeres": "Viktor Gyokeres",
    "a isak": "Alexander Isak",
    "o watkins": "Ollie Watkins",
    "j doku": "Jeremy Doku",
    "savinho": "Savinho",
    "j grealish": "Jack Grealish",
    "p neto": "Pedro Neto",
    "n jackson": "Nicolas Jackson",
    "k benzema": "Karim Benzema",
    "l suarez": "Luis Suarez",
    "a di maria": "Angel Di Maria",
    "g bale": "Gareth Bale",
    "j cruyff": "Johan Cruyff",
    "d maradona": "Diego Maradona",
    "ronaldinho": "Ronaldinho",
    "r baggio": "Roberto Baggio",
    "a del piero": "Alessandro Del Piero",
    "f totti": "Francesco Totti",
    "d drogba": "Didier Drogba",
    "s eto o": "Samuel Eto'o",
    "m van basten": "Marco van Basten",
    "k rummenigge": "Karl-Heinz Rummenigge",
    "f torres": "Fernando Torres",
    "d villa": "David Villa",
    "r van nistelrooy": "Ruud van Nistelrooy",
    "d forlan": "Diego Forlan",
    "g batistuta": "Gabriel Batistuta",
    "a shevchenko": "Andriy Shevchenko",
    "f inzaghi": "Filippo Inzaghi",
    "m owen": "Michael Owen",
    "e cantona": "Eric Cantona",
    "d bergkamp": "Dennis Bergkamp",
    "r pires": "Robert Pires",
    "t henry": "Thierry Henry",
    "romario": "Romario",
    "bebeto": "Bebeto",
    "zico": "Zico",
    "adriano": "Adriano",
    "raul": "Raul Gonzalez",
    "f morientes": "Fernando Morientes",
    "d stoichkov": "Hristo Stoichkov",
    "h stoichkov": "Hristo Stoichkov",
    "d law": "Denis Law",
    "j koller": "Jan Koller",
    "w rooney": "Wayne Rooney",
    "c tevez": "Carlos Tevez",
    "s aguero": "Sergio Aguero",
    "z ibrahimovic": "Zlatan Ibrahimovic",
    "r van persie": "Robin van Persie",
    "a robben": "Arjen Robben",
    "f ribery": "Franck Ribery",
    "e hazard": "Eden Hazard",
    "s mane": "Sadio Mane",
    "r mahrez": "Riyad Mahrez",
    "t kubo": "Takefusa Kubo",
    "k mitoma": "Kaoru Mitoma",
    "m taremi": "Mehdi Taremi",
}


def _strip_accents(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text.strip())
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def _normalize_lookup_key(name: str) -> str:
    ascii_only = _strip_accents(name).lower()
    cleaned = re.sub(r"[^a-z0-9\s]", " ", ascii_only)
    return re.sub(r"\s+", " ", cleaned).strip()


def _looks_abbreviated(name: str) -> bool:
    stripped = name.strip()
    # Matches patterns like "J. Kimmich", "M. de Ligt", "T. Müller", "A.B. Smith", "K Mbappe"
    return bool(re.match(r"^[A-Za-zÀ-ÖØ-öø-ÿ]{1,2}\.?\s+\S+", stripped))


def _expand_name_via_gemini_sync(player_name: str) -> str | None:
    """Lightweight text-only expansion for abbreviated footballer names not in static map."""
    if not settings.is_gemini_configured:
        return None

    client = genai.Client(api_key=settings.gemini_api_key)
    prompt = (
        "Convert this abbreviated football (soccer) player name from eFootball into their full real name "
        "(First Name Last Name) for searching TheSportsDB.\n"
        f"Input: {player_name}\n"
        "Return ONLY the full player name as plain text, with no quotes, markdown, or extra words."
    )

    for model_name in DEFAULT_GEMINI_FALLBACK_MODELS:
        try:
            resp = client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=types.GenerateContentConfig(temperature=0.0, max_output_tokens=32),
            )
            text = (getattr(resp, "text", None) or "").strip().strip("\"'`.\n\r ")
            first_line = text.splitlines()[0].strip() if text else ""
            if 2 <= len(first_line) <= 60 and not first_line.startswith("{"):
                return first_line
        except Exception as exc:
            logger.debug("Gemini full-name expansion failed on model '%s' for '%s': %s", model_name, player_name, exc)
            continue

    return None


def _expand_names_batch_via_gemini_sync(names: list[str]) -> dict[str, str]:
    """Resolve multiple unknown abbreviated names in one lightweight Gemini JSON call."""
    if not names or not settings.is_gemini_configured:
        return {}

    client = genai.Client(api_key=settings.gemini_api_key)
    prompt = (
        "Convert each abbreviated football (soccer) player name from eFootball into their exact full real name "
        "(First Name Last Name) for searching TheSportsDB.\n"
        f"Input JSON array: {json.dumps(names, ensure_ascii=False)}\n"
        "Return ONLY a valid JSON object mapping each exact input string to its full real name."
    )

    for model_name in DEFAULT_GEMINI_FALLBACK_MODELS:
        try:
            resp = client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    temperature=0.0,
                ),
            )
            raw = (getattr(resp, "text", None) or "").strip()
            if raw.startswith("```"):
                raw = re.sub(r"^```(?:json)?\s*", "", raw, flags=re.IGNORECASE)
                raw = re.sub(r"\s*```$", "", raw)
            parsed = json.loads(raw)
            if isinstance(parsed, dict):
                out: dict[str, str] = {}
                for k, v in parsed.items():
                    if isinstance(k, str) and isinstance(v, str) and 2 <= len(v.strip()) <= 60:
                        out[k] = v.strip()
                if out:
                    return out
        except Exception as exc:
            logger.debug("Batch Gemini name expansion failed on '%s': %s", model_name, exc)
            continue

    return {}


async def resolve_player_full_name(player_name: str) -> str:
    """Resolve abbreviated footballer names (e.g. 'J. Kimmich', 'M. de Ligt', 'T. Müller') to full names."""
    cleaned = (player_name or "").strip()
    if not cleaned:
        return ""

    key = _normalize_lookup_key(cleaned)
    if key in KNOWN_FULL_NAMES:
        return KNOWN_FULL_NAMES[key]
    if key in _FULL_NAME_CACHE:
        return _FULL_NAME_CACHE[key]

    if _looks_abbreviated(cleaned):
        expanded = await asyncio.to_thread(_expand_name_via_gemini_sync, cleaned)
        if expanded:
            _FULL_NAME_CACHE[key] = expanded
            return expanded

    return cleaned


async def prime_full_name_cache(player_names: list[str]) -> None:
    """Pre-expand unknown abbreviated names in one batch before bulk TheSportsDB lookups."""
    unknown: list[str] = []
    seen_keys: set[str] = set()
    for raw in player_names:
        cleaned = (raw or "").strip()
        if not cleaned or not _looks_abbreviated(cleaned):
            continue
        key = _normalize_lookup_key(cleaned)
        if key in KNOWN_FULL_NAMES or key in _FULL_NAME_CACHE or key in seen_keys:
            continue
        seen_keys.add(key)
        unknown.append(cleaned)

    if not unknown:
        return

    resolved = await asyncio.to_thread(_expand_names_batch_via_gemini_sync, unknown)
    for orig, full in resolved.items():
        _FULL_NAME_CACHE[_normalize_lookup_key(orig)] = full


def _extract_best_image_url(players_list: object) -> str | None:
    """Pick strCutout (priority 1) or strThumb (priority 2), preferring Soccer entries."""
    if not isinstance(players_list, list) or not players_list:
        return None

    dict_entries = [p for p in players_list if isinstance(p, dict)]
    if not dict_entries:
        return None

    soccer_entries = [
        p for p in dict_entries if str(p.get("strSport") or "").strip().lower() in ("soccer", "football")
    ]
    ordered = soccer_entries if soccer_entries else dict_entries

    # Priority 1: first soccer player (player[0]) with strCutout, else strThumb.
    for entry in ordered:
        cutout = str(entry.get("strCutout") or "").strip()
        if cutout.startswith(("http://", "https://")):
            return cutout
        thumb = str(entry.get("strThumb") or "").strip()
        if thumb.startswith(("http://", "https://")):
            return thumb

    return None


async def _search_thesportsdb(client: httpx.AsyncClient, query: str) -> str | None:
    try:
        response = await client.get(THESPORTSDB_SEARCH_URL, params={"p": query})
        response.raise_for_status()
        payload = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("TheSportsDB lookup failed for '%s': %s", query, exc)
        return None

    return _extract_best_image_url(payload.get("player"))


async def fetch_player_image(player_name: str) -> str | None:
    """
    Resolve abbreviated eFootball player name to full name and fetch portrait URL
    from the free TheSportsDB API (strCutout priority, strThumb fallback).
    """
    cleaned_name = (player_name or "").strip()
    if not cleaned_name:
        return None

    full_name = await resolve_player_full_name(cleaned_name)

    candidates: list[str] = []
    for candidate in (full_name, _strip_accents(full_name), cleaned_name, _strip_accents(cleaned_name)):
        c = candidate.strip()
        if c and c.lower() not in {x.lower() for x in candidates}:
            candidates.append(c)

    async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
        for query in candidates:
            image_url = await _search_thesportsdb(client, query)
            if image_url:
                return image_url

    return None
