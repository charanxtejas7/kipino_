from django.db import migrations


def load(apps, schema_editor):
    from recommender.management.commands.seed_activities import DATA
    Activity = apps.get_model('recommender', 'Activity')
    for row in DATA:
        t, d, c, m, cost, s, g, e, n = row[:9]
        Activity.objects.update_or_create(title=t, defaults=dict(
            description=d, categories=c, duration_minutes=m, estimated_cost=cost,
            setting=s, group_type=g, energy=e, safety_notes=n))


class Migration(migrations.Migration):
    dependencies = [('recommender', '0001_initial')]
    operations = [migrations.RunPython(load, migrations.RunPython.noop)]
