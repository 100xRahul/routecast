import os

os.environ["DJANGO_DEBUG"] = "true"

from config.settings import *  # noqa: F403 - test settings are the dev settings
