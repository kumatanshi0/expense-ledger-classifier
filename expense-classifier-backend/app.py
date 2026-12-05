from flask import Flask, request, jsonify
from flask_cors import CORS
from flask_sqlalchemy import SQLAlchemy
from flask_bcrypt import Bcrypt
import joblib
import re
import csv
import os
import pandas as pd
import jwt
import datetime
from functools import wraps

app = Flask(__name__)
CORS(app)

app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///users.db'
app.config['SECRET_KEY'] = os.environ.get('SECERT_KEY','dev-only-change-me')
db = SQLAlchemy(app)

bcrypt = Bcrypt(app)

vectorizer = joblib.load('vectorizer.pkl')
model = joblib.load('expense_model.pkl')

print("Model loaded successfully")
print(model.classes_) 

def token_required(f):
    @wraps(f)
    def decorated(*args,**kwargs):
        token=request.headers.get('Authorization')
        if not token:
            return jsonify({"error":"Token is missing."}),401
        try:
            token = token.split(" ")[1]
            data = jwt.decode(token, app.config['SECRET_KEY'], algorithms=["HS256"])
            current_user = User.query.get(data['user_id'])
        except Exception as e:
            import traceback
            traceback.print_exc()
            return jsonify({"error": "Token is invalid or expired."}), 401
        return f(current_user,*args,**kwargs)
    return decorated

class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password_hash = db.Column(db.String(200), nullable=False)

def extract_amount(text):
    text = text.replace(",", "")
    numbers = re.findall(r'\d+', text)  # findall returns ALL matches, not just first
    if numbers:
        amounts = [int(n) for n in numbers]  # convert each to int
        return max(amounts)  # pick the largest - usually the actual money amount
    return None

def determine_type_and_category(text, ml_category):
    income_keywords = ["salary", "bonus", "income", "interest", "dividend", "received", "credited"]
    electricity_keyword= ["electricity bill","light bill","bill"]
    text_lower = text.lower()
    
    for keyword in income_keywords:
        if keyword in text_lower:
            return "Income", keyword.capitalize()  # override category too
    
    for keyword in electricity_keyword:
        if keyword in text_lower:
            return "Expense", keyword.capitalize()
    
    return "Expense", ml_category  # fall back to ML prediction

def extract_account(text):
    known_banks = ["HDFC", "SBI", "ICICI", "Axis"]
    for bank in known_banks:
        if bank.lower() in text.lower():
            return bank
    return None

@app.route('/classify', methods=['POST'])
@token_required
def classify(current_user):
    data = request.get_json()
    text = data.get('text', '')

    vector = vectorizer.transform([text])
    ml_category = str(model.predict(vector)[0])
    probabilities = model.predict_proba(vector)[0]
    best_idx = probabilities.argmax()
    confidence = float(probabilities[best_idx])
    amount = extract_amount(text)
    txn_type, category = determine_type_and_category(text, ml_category)
    account = extract_account(text)
    result = {"Category": category, "Amount": amount, "Type": txn_type, "Confidence" :round(confidence,2)}
    if account:
        result["Account"] = account
    return result

@app.route('/categories', methods=['GET'])
@token_required
def get_categories(current_user):
    categories= model.classes_
    return jsonify({"categories": list(categories)})   



@app.route('/correct', methods=['POST'])
@token_required
def correct(current_user):
    data = request.get_json()
    text = data.get('text','')
    corrected_category = data.get('corrected_category','')
    note = data.get('note','')

    file_exists = os.path.exists('corrections.csv')

    with open('corrections.csv','a',newline='',encoding='utf-8') as f:
        writer = csv.writer(f)
        if not file_exists:
            writer.writerow(['text','category','note'])
        writer.writerow([text,corrected_category,note])

    return jsonify({"status":"saved"})

@app.route('/signup', methods=['POST'])
def signup():
    data=request.get_json()
    email = data.get('email','')
    password = data.get('password','')

    if not email or not password:
        return jsonify({"error":"Email and password are required"}),400

    existing_user = User.query.filter_by(email=email).first()
    if existing_user:
        return jsonify({"error":"An account with this email already exists."}),400

    password_hash = bcrypt.generate_password_hash(password).decode('utf-8')
    new_user=User(email=email,password_hash=password_hash)
    db.session.add(new_user)
    db.session.commit()
    return jsonify({"message":"Account created successfully."}),201
    print(User.query.all())

@app.route('/login', methods=['POST'])
def login():
    data=request.get_json()
    email = data.get('email','')
    password = data.get('password','')

    user = User.query.filter_by(email=email).first()

    if not user or not bcrypt.check_password_hash(user.password_hash,password):
        return jsonify({"error":"Invalid email or password."}),401

    token=jwt.encode({
        "user_id":user.id,
        "exp": datetime.datetime.utcnow()+datetime.timedelta(hours=24)
    },
    app.config['SECRET_KEY'],
    algorithm="HS256"
    )
    return jsonify({"token": token})

with app.app_context():
    db.create_all()
    print("Database created (Or already existed)")


if __name__ == '__main__':
    app.run(debug=True, port=5000)