import os
from flask import Flask


def create_app():
	app = Flask(__name__, static_folder="static", template_folder="templates")

	from routes.views import bp as views_bp

	app.register_blueprint(views_bp)
	return app


if __name__ == "__main__":
	app = create_app()
	port = int(os.environ.get("PORT", 5000))
	app.run(host="0.0.0.0", port=port, debug=True)
