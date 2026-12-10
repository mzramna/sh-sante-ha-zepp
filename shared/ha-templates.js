// Jinja templates shared by the phone side service and the watch Wi-Fi route (pure, no I/O).

// Areas that hold at least one of the given entities, with those entities only.
/** @param {string[]} ids */
export function areasTemplate(ids) {
  return (
    `{% set enabled = ${JSON.stringify(ids)} %}{% set ns = namespace(out=[]) %}` +
    "{% for a in areas() %}{% set ents = namespace(list=[]) %}" +
    "{% for e in area_entities(a) %}{% if e in enabled %}{% set ents.list = ents.list + [e] %}{% endif %}{% endfor %}" +
    '{% if ents.list %}{% set ns.out = ns.out + [{"area_id": a, "name": area_name(a), "entity_ids": ents.list}] %}{% endif %}' +
    "{% endfor %}{{ ns.out | tojson }}"
  );
}
