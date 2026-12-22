# Reference target for measurements only. Not a production image.
FROM eclipse-temurin:25-jre-noble
RUN apt-get update \
    && apt-get install -y --no-install-recommends tesseract-ocr fontconfig fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*
COPY measure.sh /measure.sh
ENV TESSDATA_PREFIX=/tessdata
ENTRYPOINT ["bash", "/measure.sh"]
