# Databricks notebook source
# Bronze: Auto Loader reads only the files that arrived since the last run. The checkpoint remembers them.
from pyspark.sql import functions as F

LANDING = "/Volumes/dustmoor/bronze/landing"
SOURCES = {"leads": "lead_id string, created_at string, channel string, campaign string, country string, buyer string",
           "bookings": "booking_id string, lead_id string, booked_at string, meeting_at string, status string, owner string",
           "deals": "deal_id string, booking_id string, closed_at string, stage string, model string, units string, amount string",
           "price_list": "model string, price string, valid_from string"}

for schema in ("bronze", "silver", "gold"):
    spark.sql(f"create schema if not exists {schema}")

# COMMAND ----------

for name, columns in SOURCES.items():
    (spark.readStream.format("cloudFiles")
        .option("cloudFiles.format", "csv").option("header", True)
        .schema(columns)
        .load(f"{LANDING}/{name}/")
        .withColumn("_file", F.col("_metadata.file_path"))
        .withColumn("_loaded_at", F.current_timestamp())
        .writeStream.option("checkpointLocation", f"{LANDING}/_checkpoints/{name}")
        .trigger(availableNow=True)  # process what is new, then stop: batch cost with streaming memory
        .toTable(f"bronze.{name}_raw")
        .awaitTermination())
