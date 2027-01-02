package com.louisruncieman.quarter;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

/** Android runs this, also when the app is closed. */
public class AutoBackupWorker extends Worker {

    public AutoBackupWorker(@NonNull Context context, @NonNull WorkerParameters parameters) {
        super(context, parameters);
    }

    @NonNull
    @Override
    public Result doWork() {
        return AutoBackup.run(getApplicationContext()) ? Result.success() : Result.retry();
    }
}
